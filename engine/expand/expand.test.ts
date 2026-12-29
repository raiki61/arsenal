import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, sep } from "node:path";
import { PACK } from "../common/pack-place";
import { expand } from "./expand";

let tmp: string;
let repo: string;
let parent: string;

// テスト用の小さい置き場。本物のワークフローは使わない。
const SOURCE: Record<string, string> = {
  "arsenal/weapons/hello.yaml": "name: hello\n",
  "arsenal/components/step-greet.yaml": "name: step-greet\n",
  "arsenal/prompts/adapters/friend.md": "# 友人\n\n$INPUTS.input は変数ではなく文である。\n",
  "arsenal/prompts/core/greet.md": "挨拶する。\n",
  "arsenal/mcp/tool.json": `{ "args": ["${PACK}/.shared/scripts/hello.ts"] }\n`,
  "engine/assemble/assemble.ts": "export {};\n",
  "arsenal/scripts/hello.ts": "export {};\n",
  "arsenal/aliases.yaml": 'aliases:\n  "@greet": { provider: claude, model: haiku }\n',
  "engine/launch/archon-config.yaml": "assistant: claude\n",
  "arsenal/tests/weapons/hello/ok.stubs.yaml": "nodes: {}\n",
  "arsenal/tests/components/step-greet/ok.stubs.yaml": "nodes: { run: {} }\n",
  // エディターや OS が作るファイルは、写らず、止めもしない。
  "arsenal/weapons/.hello.yaml.swp": "x",
  "arsenal/prompts/.DS_Store": "x",
  "arsenal/prompts/adapters/friend.md~": "x",
};

const put = (root: string, files: Record<string, string>) => {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
};
// 展開先の全ファイル（. で始まる .shared/ も含む）。区切りは、OS によらず / にそろえる。
const tree = (root: string) =>
  Object.fromEntries(
    readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((file) => statSync(join(root, file)).isFile())
      .map((file) => [file.replaceAll(sep, "/"), readFileSync(join(root, file), "utf8")]),
  );
const OLD = new Date(Date.now() - 25 * 60 * 60 * 1000); // 掃除の対象になる、1 日より前の時刻
const packs = () => readdirSync(parent).filter((entry) => /^[0-9a-f]{16}$/.test(entry));

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "expand-"));
  repo = join(tmp, "repo");
  parent = join(tmp, "packs");
  put(repo, SOURCE);
});
afterEach(() => rmSync(tmp, { recursive: true }));

test("対応の表どおりに、中身を変えずに写り、入口は arsenal/weapons/ の一覧から作られる", () => {
  const target = expand(repo, parent);
  const out = tree(target);
  expect(JSON.parse(out["archon-plugin.json"] as string)).toEqual({
    schemaVersion: 1,
    kind: "workflow-pack",
    name: "arsenal",
    description: "arsenal workflows",
    entrypoints: { hello: "hello/hello.yaml" },
  });
  delete out["archon-plugin.json"];
  expect(out).toEqual({
    "hello/hello.yaml": SOURCE["arsenal/weapons/hello.yaml"],
    "step-greet/step-greet.yaml": SOURCE["arsenal/components/step-greet.yaml"],
    "hello/fixtures/ok.stubs.yaml": SOURCE["arsenal/tests/weapons/hello/ok.stubs.yaml"],
    "step-greet/fixtures/ok.stubs.yaml": SOURCE["arsenal/tests/components/step-greet/ok.stubs.yaml"],
    "mcp/tool.json": `{ "args": ["${target.replaceAll(sep, "/")}/.shared/scripts/hello.ts"] }\n`,
    "prompts/adapters/friend.md": SOURCE["arsenal/prompts/adapters/friend.md"],
    "prompts/core/greet.md": SOURCE["arsenal/prompts/core/greet.md"],
    ".shared/scripts/assemble.ts": SOURCE["engine/assemble/assemble.ts"],
    ".shared/scripts/hello.ts": SOURCE["arsenal/scripts/hello.ts"],
    // Archon に渡す設定は、別名の後ろに仕組みの設定をつなげて作る（同じキーがあると、後ろが勝つ）。
    ".config/run-config.yaml": `${SOURCE["arsenal/aliases.yaml"]}\n${SOURCE["engine/launch/archon-config.yaml"]}`,
  });
});

test("展開先の場所の印は、展開先の絶対パスに替わり、印の無いファイルは変わらない", () => {
  put(repo, { "arsenal/components/step-greet.yaml": `name: step-greet\nmcp: "${PACK}/a.json"\n` });
  const target = expand(repo, parent);
  const out = tree(target);
  expect(out["step-greet/step-greet.yaml"]).toBe(`name: step-greet\nmcp: "${target.replaceAll(sep, "/")}/a.json"\n`);
  expect(out["prompts/core/greet.md"]).toBe(SOURCE["arsenal/prompts/core/greet.md"] as string);
});

test("同じ中身なら同じ展開先を使い、中身を変えると別の名前の展開先ができる", () => {
  const first = expand(repo, parent);
  expect(expand(repo, parent)).toBe(first);
  expect(packs()).toHaveLength(1);
  // 1 日より前に作った展開先も、使い直せば使った時刻が残り、次の起動の掃除で消えない。
  utimesSync(first, OLD, OLD);
  expect(expand(repo, parent)).toBe(first);
  put(repo, { "arsenal/prompts/core/greet.md": "別の挨拶をする。\n" });
  const second = expand(repo, parent);
  expect(second).not.toBe(first);
  expect(packs()).toHaveLength(2);
});

// Windows には、書けるファイルの大きさの上限（ulimit）が無く、写している途中で止められないので、確かめない。
test.skipIf(process.platform === "win32")("途中で止まった展開は、展開先として使われない", () => {
  // 大きい部品を写している途中で、書けるファイルの大きさの上限に当てて止める。
  put(repo, { "arsenal/prompts/core/large.md": "x".repeat(4 * 1024 * 1024) });
  const script = `import { expand } from ${JSON.stringify(join(import.meta.dir, "expand.ts"))}; expand(process.argv[1], process.argv[2]);`;
  const killed = Bun.spawnSync(["sh", "-c", `ulimit -f 1024; exec "$0" -e "$1" "$2" "$3"`, process.execPath, script, repo, parent]);
  expect(killed.exitCode).not.toBe(0);
  expect(killed.stderr.toString()).toContain("EFBIG"); // 別の理由で落ちたのではない
  expect(packs()).toEqual([]);
  // 次の起動は、出来上がった展開先を作る。
  const out = tree(expand(repo, parent));
  expect(out["prompts/core/large.md"]).toHaveLength(4 * 1024 * 1024);
  expect(packs()).toHaveLength(1);
});

test("使われずに 1 日を過ぎた展開先と、作りかけの残りは消え、新しい物は残る", () => {
  const stale = join(parent, "0000000000000000");
  const leftover = join(parent, ".tmp-0000000000000000");
  const recent = join(parent, "1111111111111111");
  for (const dir of [stale, leftover, recent]) mkdirSync(dir, { recursive: true });
  for (const dir of [stale, leftover]) utimesSync(dir, OLD, OLD);
  const current = expand(repo, parent);
  expect([stale, leftover].filter(existsSync)).toEqual([]);
  expect([recent, current].every(existsSync)).toBe(true);
});

test("置き場の決まりの外のファイルがあると、展開せずに止める", () => {
  // エラーの文には、ファイルの名前が出る。同じパスに写る 2 つのときは、写す先のパスが出る。
  const cases: [file: string, error?: string][] = [
    ["arsenal/weapons/notes.md"],
    ["arsenal/components/Greet.yaml"],
    ["arsenal/components/greet.yaml"],
    ["arsenal/weapons/sub/x.yaml"],
    ["arsenal/tests/weapons/none/a.yaml"],
    ["arsenal/tests/components/a.yaml"],
    ["arsenal/tests/a.yaml"],
    ["arsenal/tests/other/hello/a.yaml"],
    ["arsenal/weapons/step-greet.yaml", "step-greet/step-greet.yaml"],
    ["arsenal/scripts/assemble.ts", ".shared/scripts/assemble.ts"],
  ];
  // 例ごとのフォルダは、番号で分ける。名前で分けると、大文字と小文字を区別しない macOS と Windows で、Greet と greet が同じフォルダになる。
  for (const [i, [file, error = file]] of cases.entries()) {
    const bad = join(tmp, `bad-${i}`);
    put(bad, { ...SOURCE, [file]: "x\n" });
    expect(() => expand(bad, parent)).toThrow(error);
  }
  // ワークフローが 1 本も無いと、空のパックを作らずに止める。
  const empty = join(tmp, "empty");
  put(empty, Object.fromEntries(Object.entries(SOURCE).filter(([file]) => !file.startsWith("arsenal/weapons/") && !file.startsWith("arsenal/tests/"))));
  expect(() => expand(empty, parent)).toThrow("arsenal/weapons/");
  // Archon に渡す設定の元が無いと、別名の無い設定を作らずに止める。
  for (const file of ["arsenal/aliases.yaml", "engine/launch/archon-config.yaml"]) {
    const missing = join(tmp, `missing-${basename(file)}`);
    put(missing, Object.fromEntries(Object.entries(SOURCE).filter(([path]) => path !== file)));
    expect(() => expand(missing, parent)).toThrow(basename(file)); // Windows では、エラーの文のパスが \ で区切られる
  }
  expect(existsSync(parent)).toBe(false);
});
