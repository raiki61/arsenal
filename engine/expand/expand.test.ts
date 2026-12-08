import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expand } from "./expand";

let tmp: string;
let repo: string;
let parent: string;

// テスト用の小さい置き場。本物のワークフローは使わない。
const SOURCE: Record<string, string> = {
  "workflows/hello.yaml": "name: hello\n",
  "steps/greet.yaml": "name: step-greet\n",
  "facets/personas/friend.md": "# 友人\n\n$INPUTS.input は変数ではなく文である。\n",
  "facets/instructions/greet.md": "挨拶する。\n",
  "engine/scripts/assemble.ts": "export {};\n",
  "tests/workflows/hello/ok.stubs.yaml": "nodes: {}\n",
  "tests/steps/greet/ok.stubs.yaml": "nodes: { run: {} }\n",
};

const put = (root: string, files: Record<string, string>) => {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
};
const tree = (root: string) =>
  Object.fromEntries(
    readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((file) => statSync(join(root, file)).isFile())
      .sort()
      .map((file) => [file, readFileSync(join(root, file), "utf8")]),
  );
const packs = () => readdirSync(parent).filter((entry) => /^[0-9a-f]{16}$/.test(entry));

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "expand-"));
  repo = join(tmp, "repo");
  parent = join(tmp, "packs");
  put(repo, SOURCE);
});
afterEach(() => rmSync(tmp, { recursive: true }));

test("対応の表どおりに、中身を変えずに写り、入口は workflows/ の一覧から作られる", () => {
  const out = tree(expand(repo, parent));
  expect(JSON.parse(out["archon-plugin.json"] as string)).toEqual({
    schemaVersion: 1,
    kind: "workflow-pack",
    name: "arsenal",
    description: "arsenal workflows",
    entrypoints: { hello: "hello/hello.yaml" },
  });
  delete out["archon-plugin.json"];
  expect(out).toEqual({
    "hello/hello.yaml": SOURCE["workflows/hello.yaml"],
    "step-greet/step-greet.yaml": SOURCE["steps/greet.yaml"],
    "hello/fixtures/ok.stubs.yaml": SOURCE["tests/workflows/hello/ok.stubs.yaml"],
    "step-greet/fixtures/ok.stubs.yaml": SOURCE["tests/steps/greet/ok.stubs.yaml"],
    "facets/personas/friend.md": SOURCE["facets/personas/friend.md"],
    "facets/instructions/greet.md": SOURCE["facets/instructions/greet.md"],
    ".shared/scripts/assemble.ts": SOURCE["engine/scripts/assemble.ts"],
  });
});

test("同じ中身なら同じ展開先を使い、中身を変えると別の名前の展開先ができる", () => {
  const first = expand(repo, parent);
  expect(expand(repo, parent)).toBe(first);
  expect(packs()).toHaveLength(1);
  // 1 日より前に作った展開先も、使い直せば使った時刻が残り、次の起動の掃除で消えない。
  const old = new Date(Date.now() - 25 * 60 * 60 * 1000);
  utimesSync(first, old, old);
  expect(expand(repo, parent)).toBe(first);
  put(repo, { "facets/instructions/greet.md": "別の挨拶をする。\n" });
  const second = expand(repo, parent);
  expect(second).not.toBe(first);
  expect(packs()).toHaveLength(2);
});

test("途中で止まった展開は、展開先として使われない", () => {
  // 大きい部品を写している途中で、書けるファイルの大きさの上限に当てて止める。
  put(repo, { "facets/knowledge/large.md": "x".repeat(4 * 1024 * 1024) });
  const script = `import { expand } from ${JSON.stringify(join(import.meta.dir, "expand.ts"))}; expand(process.argv[1], process.argv[2]);`;
  const killed = Bun.spawnSync(["sh", "-c", `ulimit -f 1024; exec "$0" -e "$1" "$2" "$3"`, process.execPath, script, repo, parent]);
  expect(killed.exitCode).not.toBe(0);
  expect(killed.stderr.toString()).toContain("EFBIG"); // 別の理由で落ちたのではない
  expect(packs()).toEqual([]);
  // 次の起動は、出来上がった展開先を作る。
  const out = tree(expand(repo, parent));
  expect(out["facets/knowledge/large.md"]).toHaveLength(4 * 1024 * 1024);
  expect(packs()).toHaveLength(1);
});

test("使われずに 1 日を過ぎた展開先と、作りかけの残りは消え、新しい物は残る", () => {
  const stale = join(parent, "0000000000000000");
  const leftover = join(parent, ".tmp-0000000000000000");
  const recent = join(parent, "1111111111111111");
  for (const dir of [stale, leftover, recent]) mkdirSync(dir, { recursive: true });
  const old = new Date(Date.now() - 25 * 60 * 60 * 1000);
  for (const dir of [stale, leftover]) utimesSync(dir, old, old);
  const current = expand(repo, parent);
  expect([stale, leftover].filter(existsSync)).toEqual([]);
  expect([recent, current].every(existsSync)).toBe(true);
});

test("置き場の決まりの外のファイルがあると、展開せずに止める", () => {
  // workflows/ と steps/ には <名前>.yaml だけ。tests/ の答えの例は、あるワークフローかステップの名前のフォルダの下だけ。
  // 2 つの置き場が同じパスに写る物（workflows/step-greet.yaml と steps/greet.yaml）も止める。
  for (const [file, error] of [
    ["workflows/notes.md", "workflows/notes.md"],
    ["steps/Greet.yaml", "steps/Greet.yaml"],
    ["workflows/sub/x.yaml", "workflows/sub/x.yaml"],
    ["tests/workflows/none/a.yaml", "tests/workflows/none/a.yaml"],
    ["tests/steps/a.yaml", "tests/steps/a.yaml"],
    ["tests/a.yaml", "tests/a.yaml"],
    ["tests/other/hello/a.yaml", "tests/other/hello/a.yaml"],
    ["workflows/step-greet.yaml", "step-greet/step-greet.yaml"],
  ]) {
    const bad = join(tmp, `bad-${file.replaceAll("/", "-")}`);
    put(bad, { ...SOURCE, [file as string]: "x\n" });
    expect(() => expand(bad, parent)).toThrow(error);
  }
  // tests/ のほかの置き場が無いと、空のパックを作らずに止める。
  for (const dir of ["workflows", "steps", "facets", "engine/scripts"]) {
    const bad = join(tmp, `missing-${dir.replaceAll("/", "-")}`);
    put(bad, Object.fromEntries(Object.entries(SOURCE).filter(([file]) => !file.startsWith(`${dir}/`))));
    expect(() => expand(bad, parent)).toThrow(dir);
  }
  expect(existsSync(parent)).toBe(false);
});
