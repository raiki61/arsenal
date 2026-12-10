import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { expand } from "../expand/expand";

const repo = join(import.meta.dir, "../..");
// 環境変数は、呼び出し元の値をそのまま渡す。認証と Claude Code の設定フォルダは、呼び出し元が決めた物だからである（docs/specs/launch.md の 3 章）。
// 替えるのは、Archon の実行状態を置く専用フォルダだけ（理由は、同じ 3 章）。
const home = join(homedir(), ".arsenal");
const env = { ...process.env, ARCHON_HOME: join(home, "archon-home") };

function fail(kind: string, detail: string): never {
  console.error(`launch: ${kind}: ${detail}`);
  process.exit(1);
}

const pinned = readFileSync(join(repo, "ARCHON_VERSION"), "utf8").split("\n")[0];
const install = `; install it with: bun "${join(import.meta.dir, "install-archon.ts")}"`;
let installed: string | undefined;
let why = "";
try {
  const version = Bun.spawnSync(["archon", "--version"], { env, stdout: "pipe", stderr: "pipe" });
  installed = version.stdout.toString().match(/^Archon CLI (v\S+)/m)?.[1];
  // 版が読めなかったときは、Archon が失敗した理由（終了コードと標準エラーの頭）も出す。
  if (installed === undefined) why = ` (exit ${version.exitCode}: ${version.stderr.toString().split("\n")[0]})`;
} catch (error) {
  fail("version-mismatch", `ARCHON_VERSION pins ${pinned}, but archon cannot run: ${error instanceof Error ? error.message : String(error)}${install}`);
}
if (installed !== pinned) fail("version-mismatch", `ARCHON_VERSION pins ${pinned}, but the installed archon is ${installed ?? "unknown"}${why}${install}`);

// Archon の登録先を、いまのリポジトリの本体（`git worktree list` の 1 行目）にそろえる。どの登録を付け替えるかは、docs/specs/launch.md の 3 章の「Archon の登録をそろえる」。
// Archon が、作業ツリーから起動したときに本体を登録するようになれば外せる（開発ルール 4.3）。
function register() {
  const git = (...a: string[]) =>
    Bun.spawnSync(["git", ...a], { stderr: "ignore" })
      .stdout.toString()
      .trim();
  const trees = [...git("worktree", "list", "--porcelain").matchAll(/^worktree (.+)$/gm)].map((m) => resolve(m[1] as string));
  const primary = trees[0];
  if (primary === undefined) return; // git の外。登録は Archon に任せる
  const listed = Bun.spawnSync(["archon", "project", "list", "--json"], { env, stderr: "ignore" });
  if (listed.exitCode !== 0) return; // 一覧が読めない。登録は Archon に任せる
  const origin = git("remote", "get-url", "origin");
  const projects: { name: string; default_cwd: string; repository_url: string | null }[] = JSON.parse(listed.stdout.toString()).projects;
  const ours = projects.find((p) => trees.includes(resolve(p.default_cwd)) || p.repository_url === origin);
  const movable = (path: string) => path !== primary && (trees.includes(path) || !existsSync(path));
  if (ours === undefined) Bun.spawnSync(["archon", "project", "add", primary], { env, stdout: "ignore", stderr: "ignore" });
  else if (movable(resolve(ours.default_cwd))) Bun.spawnSync(["archon", "chat", `/update-project "${ours.name}" "${primary}"`], { env, stdout: 2, stderr: 2 }); // `--json` の出力に混ぜない
}

// 呼び出し元の引数の後ろ（`--` があれば、その前）に足す。Archon は、重なったオプションの後ろの値を使い、`--` の後ろはオプションとして読まない。
// 渡すのは、リポジトリではなく、動かす直前に作った展開先と、展開がその中に作った設定である（docs/specs/launch.md の 3 章）。
const args = process.argv.slice(2);
if (args[0] === "workflow" && args[1] === "run") {
  let source: string;
  try {
    source = expand(repo, join(home, "packs"));
  } catch (error) {
    fail("expand-failed", error instanceof Error ? error.message : String(error));
  }
  const end = args.indexOf("--");
  args.splice(end < 0 ? args.length : end, 0, "--workflow-source", source, "--config", join(source, ".config/run-config.yaml"));
  register();
}
const child = Bun.spawn(["archon", ...args], { env, stdio: ["inherit", "inherit", "inherit"] });
process.exit(await child.exited);
