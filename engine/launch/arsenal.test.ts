import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, delimiter, dirname, join } from "node:path";

const source = join(import.meta.dir, "../..");
const TOKEN = "test-token-0000";
// Archon の代わり。受け取った引数と環境変数の名前を出す。どの OS でも実行できる形にするため、bun で 1 つの実行ファイルにする。
const FAKE_ARCHON = `import { appendFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
const args = process.argv.slice(2);
const here = (name) => join(dirname(process.execPath), name);
if (args[0] === "--version") {
  console.log("Archon CLI " + readFileSync(here("version"), "utf8"));
} else if (args[0] === "project" || args[0] === "chat") {
  // 登録の命令は、受け取った引数を 1 行ずつ残す。一覧は、テストが書いた登録を返す。
  appendFileSync(here("calls"), JSON.stringify(args) + "\\n");
  if (args[1] === "list") console.log(readFileSync(here("projects.json"), "utf8"));
} else {
  for (const a of args) console.log("arg=" + a);
  console.log("CLAUDE_CONFIG_DIR=" + (process.env.CLAUDE_CONFIG_DIR ?? ""));
  console.log("ARCHON_HOME=" + (process.env.ARCHON_HOME ?? ""));
  for (const name of Object.keys(process.env)) console.log("name=" + name);
}
`;

let tmp: string;
let repo: string;
let home: string;
let bin: string;

// 実行ファイルを作るのは 1 回だけにする（大きいため）。版は、テストごとに書き直す。
// 一時フォルダは、本当のパスに直す。macOS の /var は /private/var を指し、Windows の一時フォルダは短い名前（RUNNER~1 など）で返り、起動スクリプトが出すパスと字が合わないため。
beforeAll(() => {
  bin = realpathSync.native(mkdtempSync(join(tmpdir(), "launch-bin-")));
  writeFileSync(join(bin, "fake.ts"), FAKE_ARCHON);
  const build = Bun.spawnSync([process.execPath, "build", "--compile", join(bin, "fake.ts"), "--outfile", join(bin, "archon")]);
  if (build.exitCode !== 0) throw new Error(build.stderr.toString());
});
afterAll(() => rmSync(bin, { recursive: true }));

beforeEach(() => {
  tmp = realpathSync.native(mkdtempSync(join(tmpdir(), "launch-")));
  home = join(tmp, "home");
  mkdirSync(home);
  writeFileSync(join(bin, "version"), readFileSync(join(source, "ARCHON_VERSION"), "utf8").split("\n")[0] as string);
  writeFileSync(join(bin, "calls"), "");
  writeFileSync(join(bin, "projects.json"), JSON.stringify({ projects: [] }));
  // 起動スクリプトは、自分の置かれたリポジトリから展開する。テスト用の小さい置き場を持つ写しから起動する。
  repo = join(tmp, "repo");
  for (const path of ["ARCHON_VERSION", "aliases.yaml", "engine"]) cpSync(join(source, path), join(repo, path), { recursive: true });
  mkdirSync(join(repo, "weapons"));
  writeFileSync(join(repo, "weapons/hello.yaml"), "name: hello\n");
});
afterEach(() => rmSync(tmp, { recursive: true }));

// cwd は、起動するフォルダ。既定は git の外（一時フォルダ）で、登録をそろえる処理は何もしない。
async function launch(args: string[], extra: Record<string, string> = {}, cwd = tmp) {
  // Windows は、ホームを HOME ではなく USERPROFILE から取る。
  const env: Record<string, string> = { PATH: `${bin}${delimiter}${process.env.PATH}`, HOME: home, USERPROFILE: home, CLAUDE_CODE_OAUTH_TOKEN: TOKEN, ...extra };
  const child = Bun.spawn([process.execPath, join(repo, "engine/launch/arsenal.ts"), ...args], { env, cwd, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  const pick = (prefix: string) =>
    stdout
      .split("\n")
      .filter((l) => l.startsWith(prefix))
      .map((l) => l.slice(prefix.length));
  return { stdout, stderr, code, pick };
}

test("Archon のホームだけが専用フォルダを指し、呼び出し元の環境変数は、設定フォルダと認証を含めて、そのまま渡る", async () => {
  const r = await launch(["status"], { CLAUDE_CONFIG_DIR: "/elsewhere", ARCHON_HOME: "/callers", ANTHROPIC_API_KEY: "k", HTTPS_PROXY: "http://p" });
  expect(r.pick("ARCHON_HOME=")).toEqual([join(home, ".arsenal/archon-home")]);
  expect(r.pick("CLAUDE_CONFIG_DIR=")).toEqual(["/elsewhere"]);
  for (const name of ["CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_API_KEY", "HTTPS_PROXY"]) expect(r.pick("name=")).toContain(name);
});

test("workflow run 以外では、引数が変わらずに渡る", async () => {
  for (const args of [
    ["status", "--foo", "a b"],
    ["workflow", "list"],
  ]) {
    expect((await launch(args)).pick("arg=")).toEqual(args);
  }
});

test("認証の値は、出力にも引数にも現れない", async () => {
  const r = await launch(["status"]);
  expect(r.stdout + r.stderr).not.toContain(TOKEN);
});

test("版が違うと、version-mismatch で終了し、起動しない", async () => {
  writeFileSync(join(bin, "version"), "v0.0.1");
  const r = await launch(["status"]);
  expect(r.code).toBe(1);
  expect(r.stderr).toStartWith("launch: version-mismatch: ");
  expect(r.stderr).toContain(`install it with: bun "${join(repo, "engine/launch/install-archon.ts")}"`);
  expect(r.stdout).toBe("");
});

test("workflow run のとき、展開先と設定の 2 つが足され、ほかは変わらない", async () => {
  for (const [args, before, after] of [
    [["workflow", "run", "foo", "--input", "x"], ["workflow", "run", "foo", "--input", "x"], []],
    [
      ["workflow", "run", "foo", "--", "text"],
      ["workflow", "run", "foo"],
      ["--", "text"],
    ],
  ] as [string[], string[], string[]][]) {
    const got = (await launch(args)).pick("arg=");
    const source = got[before.length + 1] as string;
    expect(got).toEqual([...before, "--workflow-source", source, "--config", join(source, ".config/run-config.yaml"), ...after]);
    // 展開先は、ホームの ~/.arsenal/packs/ の下にあり、パックの宣言がある。名前と数は、展開のテストが見る。
    expect(dirname(source)).toBe(join(home, ".arsenal/packs"));
    for (const file of ["archon-plugin.json", ".config/run-config.yaml"]) expect(existsSync(join(source, file))).toBe(true);
  }
});

test("workflow run 以外では、展開しない", async () => {
  await launch(["workflow", "list"]);
  expect(existsSync(join(home, ".arsenal/packs"))).toBe(false);
});

// 本体 1 つと、そこから作った作業ツリー 2 つ、同じリモートの別の clone 1 つを作り、Archon の登録先を変えて、登録の命令を見る。
test("workflow run のとき、Archon の登録先を本体にそろえる。別の生きた clone の登録には触らない", async () => {
  const run = (cwd: string, ...a: string[]) => {
    const r = Bun.spawnSync(["git", "-c", "user.name=t", "-c", "user.email=t@example.invalid", ...a], { cwd, stderr: "pipe" });
    if (r.exitCode !== 0) throw new Error(r.stderr.toString());
  };
  const [primary, wt1, wt2, other] = ["primary", "wt1", "wt2", "other"].map((name) => join(tmp, name)) as [string, string, string, string];
  const origin = join(tmp, "origin.git");
  run(tmp, "init", "-q", "--bare", origin);
  run(tmp, "clone", "-q", origin, primary);
  run(primary, "commit", "-q", "--allow-empty", "-m", "init");
  for (const wt of [wt1, wt2]) run(primary, "worktree", "add", "-q", "-b", basename(wt), wt);
  run(tmp, "clone", "-q", origin, other);
  const update = (to: string) => ["chat", `/update-project "o/r" "${to}"`];
  for (const [registered, cwd, want] of [
    [undefined, wt1, [["project", "add", primary]]],
    [wt1, wt2, [update(primary)]],
    [join(tmp, "gone"), primary, [update(primary)]],
    [primary, wt2, []],
    [other, wt2, []],
  ] as [string | undefined, string, string[][]][]) {
    const projects = registered === undefined ? [] : [{ name: "o/r", default_cwd: registered, repository_url: origin }];
    writeFileSync(join(bin, "projects.json"), JSON.stringify({ projects }));
    writeFileSync(join(bin, "calls"), "");
    await launch(["workflow", "run", "foo"], {}, cwd);
    const calls = readFileSync(join(bin, "calls"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect({ registered, calls }).toEqual({ registered, calls: [["project", "list", "--json"], ...want] });
  }
});

test("git の外で workflow run を打つと、登録の命令を打たない", async () => {
  await launch(["workflow", "run", "foo"]);
  expect(readFileSync(join(bin, "calls"), "utf8")).toBe("");
});
