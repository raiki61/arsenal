// 起動スクリプト。Archon を起動する、ただ 1 つの入口。動かす直前に展開（engine/expand/）を呼び、展開先を Archon に渡す。境界は docs/specs/launch.md の「境界」。
// このフォルダには、ほかに、Archon に渡す設定の仕組みの側（archon-config.yaml）、フィクスチャを動かす workflow-test.ts、Archon を入れる install-archon.ts を置く（役は、それぞれの頭）。
import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { expand } from "../expand/expand";
import { archon, pinned, unsupported } from "./install-archon";

const repo = join(import.meta.dir, "../..");
// 環境変数は、呼び出し元の値をそのまま渡す。認証と Claude Code の設定フォルダは、呼び出し元が決めた物だからである（docs/specs/launch.md の「環境変数、向け直す場所、展開」）。
// 替えるのは、Archon の実行状態を置く Archon のホームだけ（理由は、同じ「環境変数、向け直す場所、展開」）。版ごとに分ける訳は、方式設計書の「バージョンの固定」。
const home = join(homedir(), ".arsenal");
const env = { ...process.env, ARCHON_HOME: join(home, `archon-home-${pinned}`) };

function fail(kind: string, detail: string): never {
  console.error(`launch: ${kind}: ${detail}`);
  process.exit(1);
}

const install = unsupported
  ? `; it cannot be installed on this machine: ${unsupported}. Run arsenal on a machine with one of these`
  : `; install it with: bun "${join(import.meta.dir, "install-archon.ts")}"`;
let installed: string | undefined;
let why = "";
try {
  const version = Bun.spawnSync([archon, "--version"], { env, stdout: "pipe", stderr: "pipe" });
  installed = version.stdout.toString().match(/^Archon CLI (v\S+)/m)?.[1];
  // 版が読めないだけでは直せないので、Archon が失敗した理由も出す。
  if (installed === undefined) why = ` (exit ${version.exitCode}: ${version.stderr.toString().split("\n")[0]})`;
} catch (error) {
  fail("version-mismatch", `ARCHON_VERSION pins ${pinned}, but ${archon} cannot run: ${error instanceof Error ? error.message : String(error)}${install}`);
}
if (installed !== pinned) fail("version-mismatch", `ARCHON_VERSION pins ${pinned}, but ${archon} is ${installed ?? "unknown"}${why}${install}`);

// その場（--no-worktree）で動かす先の、Archon のプロジェクトの ID。Archon は、打った場所でなく、プロジェクトに登録した場所で動く。
// 作業ツリーを普通に登録すると本体の登録が返り、同じリモートの別の clone は断られるので、folder でも登録を試す。
// Archon が、打った場所で動かす指定を持ったら外せる。
function projectHere(): string {
  let said = "";
  try {
    const git = Bun.spawnSync(["git", "rev-parse", "--show-toplevel"], { stdout: "pipe", stderr: "pipe" });
    if (git.exitCode !== 0) throw new Error(git.stderr.toString().trim());
    const root = realpathSync.native(git.stdout.toString().replace(/\r?\n$/, ""));
    for (const kind of [[], ["--folder"]]) {
      const add = Bun.spawnSync([archon, "project", "add", "--path", root, ...kind, "--json"], { env, stdout: "pipe", stderr: "pipe" });
      said = `${add.stdout}${add.stderr}`.trim();
      const { project } = add.exitCode === 0 ? JSON.parse(add.stdout.toString()) : {};
      if (project && realpathSync.native(project.path) === root) return project.id;
    }
    throw new Error(`Archon did not register ${root}`);
  } catch (error) {
    fail("no-project", `${error instanceof Error ? error.message : String(error)}${said && `: ${said}`}`);
  }
}

// 呼び出し元の引数の後ろ（`--` があれば、その前）に足す。Archon は、重なったオプションの後ろの値を使い、`--` の後ろはオプションとして読まない。
// 渡すのは、リポジトリではなく、動かす直前に作った展開先と、展開がその中に作った設定である（docs/specs/launch.md の「環境変数、向け直す場所、展開」）。
// workflow run にも足すのは、--source を受けない run を Archon に断らせ、設定を切り離さずに動かさせないため。
const args = process.argv.slice(2);
if (args[0] === "workflow" && (args[1] === "try" || args[1] === "run")) {
  let source: string;
  try {
    source = expand(repo, join(home, "packs"));
  } catch (error) {
    fail("expand-failed", error instanceof Error ? error.message : String(error));
  }
  const end = args.includes("--") ? args.indexOf("--") : args.length;
  const here = args.slice(0, end).includes("--no-worktree") ? ["--project", projectHere()] : [];
  args.splice(end, 0, "--source", source, "--config", join(source, ".config/run-config.yaml"), ...here);
}
const child = Bun.spawn([archon, ...args], { env, stdio: ["inherit", "inherit", "inherit"] });
process.exit(await child.exited);
