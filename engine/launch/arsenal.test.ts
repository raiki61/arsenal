import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import { appendFileSync, cpSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";

const source = join(import.meta.dir, "../..");
const TOKEN = "test-token-0000";
const EXE = process.platform === "win32" ? ".exe" : "";
const PINNED = readFileSync(join(source, "ARCHON_VERSION"), "utf8").split("\n")[0] as string;
// Archon の代わり。受け取った引数と環境変数の名前を出す。どの OS でも実行できる形にするため、bun で 1 つの実行ファイルにする。
const FAKE_ARCHON = `import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
const args = process.argv.slice(2);
if (args[0] === "--version") {
  console.log("Archon CLI " + readFileSync(join(dirname(process.execPath), "version"), "utf8"));
} else if (args[0] === "project") {
  // ADD_REFUSED: plain は普通の登録だけ（別の clone の代わり）、all は folder も断る。
  const root = args[args.indexOf("--path") + 1];
  const folder = args.includes("--folder");
  if (process.env.ADD_REFUSED === "all" || (process.env.ADD_REFUSED && !folder)) {
    console.log(JSON.stringify({ ok: false, refusal: { message: "refused by Archon" } }));
    process.exit(2);
  }
  const path = folder ? root : (process.env.PRIMARY ?? root);
  console.log(JSON.stringify({ ok: true, project: { id: (folder ? "folder:" : "repo:") + path, path } }));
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
let placed: string; // 起動スクリプトが動かす、固定した版の Archon（~/.arsenal/bin/archon-<タグ>）

// 実行ファイルを作るのは 1 回だけにする（大きいため）。版は、テストごとに書き直す。
// 一時フォルダは、本当のパスに直す。macOS の /var は /private/var を指し、Windows の一時フォルダは短い名前（RUNNER~1 など）で返り、起動スクリプトが出すパスと字が合わないため。
beforeAll(() => {
  bin = realpathSync.native(mkdtempSync(join(tmpdir(), "launch-bin-")));
  writeFileSync(join(bin, "fake.ts"), FAKE_ARCHON);
  const build = Bun.spawnSync([process.execPath, "build", "--compile", join(bin, "fake.ts"), "--outfile", join(bin, `archon${EXE}`)]);
  if (build.exitCode !== 0) throw new Error(build.stderr.toString());
});
afterAll(() => rmSync(bin, { recursive: true }));

beforeEach(() => {
  tmp = realpathSync.native(mkdtempSync(join(tmpdir(), "launch-")));
  home = join(tmp, "home");
  mkdirSync(home);
  // 固定した版の Archon の場所に、偽物を置く（大きいので、写さずにリンクする）。偽物は、自分の隣の version の字を版として出す。
  placed = join(home, ".arsenal/bin", `archon-${PINNED}${EXE}`);
  mkdirSync(dirname(placed), { recursive: true });
  linkSync(join(bin, `archon${EXE}`), placed);
  writeFileSync(join(dirname(placed), "version"), PINNED);
  // 起動スクリプトは、自分の置かれたリポジトリから展開する。テスト用の小さい置き場を持つ写しから起動する。
  repo = join(tmp, "repo");
  for (const path of ["ARCHON_VERSION", "arsenal/aliases.yaml", "engine"]) cpSync(join(source, path), join(repo, path), { recursive: true });
  // 動かしている OS と CPU の行を足す。本物の ARCHON_VERSION に行の無い機械でも、同じ結果にするため。
  appendFileSync(join(repo, "ARCHON_VERSION"), `${"0".repeat(64)}  archon-${process.platform.replace("win32", "windows")}-${process.arch}${EXE}\n`);
  mkdirSync(join(repo, "arsenal/weapons"));
  writeFileSync(join(repo, "arsenal/weapons/hello.yaml"), "name: hello\n");
});
afterEach(() => rmSync(tmp, { recursive: true }));

async function launch(args: string[], extra: Record<string, string> = {}, cwd = tmp) {
  // Windows は、ホームを HOME ではなく USERPROFILE から取る。
  const env: Record<string, string> = { PATH: process.env.PATH ?? "", HOME: home, USERPROFILE: home, CLAUDE_CODE_OAUTH_TOKEN: TOKEN, ...extra };
  const child = Bun.spawn([process.execPath, join(repo, "engine/launch/arsenal.ts"), ...args], { cwd, env, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  const pick = (prefix: string) =>
    stdout
      .split("\n")
      .filter((l) => l.startsWith(prefix))
      .map((l) => l.slice(prefix.length));
  return { stdout, stderr, code, pick };
}

test("Archon のホームだけが、固定した版の arsenal 専用の場所を指し、呼び出し元の環境変数は、設定フォルダと認証を含めて、そのまま渡る", async () => {
  const r = await launch(["status"], { CLAUDE_CONFIG_DIR: "/elsewhere", ARCHON_HOME: "/callers", ANTHROPIC_API_KEY: "k", HTTPS_PROXY: "http://p" });
  expect(r.pick("ARCHON_HOME=")).toEqual([join(home, `.arsenal/archon-home-${PINNED}`)]);
  expect(r.pick("CLAUDE_CONFIG_DIR=")).toEqual(["/elsewhere"]);
  for (const name of ["CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_API_KEY", "HTTPS_PROXY"]) expect(r.pick("name=")).toContain(name);
});

test("workflow try と run 以外では、引数が変わらずに渡る", async () => {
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

test("~/.arsenal/bin/archon-<タグ> の版が違うと、version-mismatch で終了し、起動しない", async () => {
  writeFileSync(join(dirname(placed), "version"), "v0.0.1");
  const r = await launch(["status"]);
  expect(r.code).toBe(1);
  expect(r.stderr).toStartWith("launch: version-mismatch: ");
  expect(r.stderr).toContain(`install it with: bun "${join(repo, "engine/launch/install-archon.ts")}"`);
  expect(r.stdout).toBe("");
});

test("~/.arsenal/bin/archon-<タグ> が無いと、PATH に archon があっても動かさず、version-mismatch で入れる 1 行を出す", async () => {
  rmSync(placed);
  const r = await launch(["status"], { PATH: `${bin}${delimiter}${process.env.PATH}` });
  expect(r.code).toBe(1);
  expect(r.stderr).toStartWith(`launch: version-mismatch: ARCHON_VERSION pins ${PINNED}, but ${placed} cannot run: `);
  expect(r.stderr).toContain("install it with");
  expect(r.stdout).toBe("");
});

test("この OS と CPU の照合の値が ARCHON_VERSION に無いと、入れる 1 行を出さずに、入れられない訳と、入れられる成果物を出す", async () => {
  rmSync(placed);
  writeFileSync(join(repo, "ARCHON_VERSION"), `${PINNED}\n0000\n${"0".repeat(64)}  archon-other-cpu\n`);
  const r = await launch(["status"]);
  expect(r.code).toBe(1);
  expect(r.stderr).toStartWith("launch: version-mismatch: ");
  expect(r.stderr).toContain("it cannot be installed on this machine: ARCHON_VERSION has no SHA-256 for archon-");
  expect(r.stderr).toContain("(it has: archon-other-cpu)");
  expect(r.stderr).not.toContain("install it with");
});

test("~/.arsenal/bin/archon-<タグ> が動いても版が読めないと、version-mismatch で終了コードと標準エラーの頭を出す", async () => {
  writeFileSync(join(dirname(placed), "version"), "garbage");
  const r = await launch(["status"]);
  expect(r.code).toBe(1);
  expect(r.stderr).toContain(`but ${placed} is unknown (exit 0: `);
  expect(r.stderr).toContain("install it with");
});

test("workflow try と run のとき、展開先と設定の 2 つが足され、ほかは変わらない", async () => {
  for (const [args, before, after] of [
    [["workflow", "try", "--workflow", "foo", "--project", "p"], ["workflow", "try", "--workflow", "foo", "--project", "p"], []],
    [["workflow", "run", "foo"], ["workflow", "run", "foo"], []],
    [
      ["workflow", "try", "--", "--no-worktree"],
      ["workflow", "try"],
      ["--", "--no-worktree"],
    ],
  ] as [string[], string[], string[]][]) {
    const got = (await launch(args)).pick("arg=");
    const source = got[before.length + 1] as string;
    expect(got).toEqual([...before, "--source", source, "--config", join(source, ".config/run-config.yaml"), ...after]);
    // 展開先は、ホームの ~/.arsenal/packs/ の下にあり、パックの宣言がある。名前と数は、展開のテストが見る。
    expect(dirname(source)).toBe(join(home, ".arsenal/packs"));
    for (const file of ["archon-plugin.json", ".config/run-config.yaml"]) expect(existsSync(join(source, file))).toBe(true);
  }
});

test("--no-worktree のとき、打った場所のリポジトリの根のプロジェクトで動かす。登録が本体を返すか断られたら、根そのものを folder で登録する", async () => {
  const root = join(tmp, "target");
  mkdirSync(join(root, "sub"), { recursive: true });
  Bun.spawnSync(["git", "init", "-q", root]);
  for (const [extra, id] of [
    [{}, `repo:${root}`],
    [{ PRIMARY: tmp }, `folder:${root}`],
    [{ ADD_REFUSED: "plain" }, `folder:${root}`],
  ] as [Record<string, string>, string][]) {
    const got = (await launch(["workflow", "try", "--project", "callers", "--no-worktree"], extra, join(root, "sub"))).pick("arg=");
    expect(got.slice(-2)).toEqual(["--project", id]);
  }
});

test("--no-worktree で、登録がどれも断られるか、git のリポジトリの外なら、no-project で訳を出して終了し、起動しない", async () => {
  const root = join(tmp, "target");
  Bun.spawnSync(["git", "init", "-q", root]);
  for (const [cwd, says] of [
    [root, "refused by Archon"],
    [tmp, "not a git repository"],
  ] as [string, string][]) {
    const r = await launch(["workflow", "try", "--no-worktree"], { ADD_REFUSED: "all", GIT_CEILING_DIRECTORIES: dirname(tmp) }, cwd);
    expect(r.code).toBe(1);
    expect(r.stderr).toStartWith("launch: no-project: ");
    expect(r.stderr).toContain(says);
    expect(r.stdout).toBe("");
  }
});

test("workflow try と run 以外では、展開しない", async () => {
  await launch(["workflow", "list"]);
  expect(existsSync(join(home, ".arsenal/packs"))).toBe(false);
});

test("プラグインの宣言が起動のしかたとして示すのは、起動スクリプトの仕様の「境界」の入口の 1 つで、その場所に在る", () => {
  const manifest = JSON.parse(readFileSync(join(source, ".claude-plugin/plugin.json"), "utf8"));
  const spec = readFileSync(join(source, "docs/specs/launch.md"), "utf8");
  const section = /^## \d+\. 境界\n([\s\S]*?)(?=^## )/m.exec(spec)?.[1] ?? "";
  const entry = /入口のファイルは `([^`]+)` の 1 つである/.exec(section)?.[1];
  expect(entry).toBeDefined();
  expect(manifest.metadata.launchers).toEqual([{ program: "bun", script: entry }]);
  expect(existsSync(join(source, entry as string))).toBe(true);
});
