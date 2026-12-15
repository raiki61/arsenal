// 起動スクリプト。Archon を起動する、ただ 1 つの入口。動かす直前に展開（engine/expand/）を呼び、展開先を Archon に渡す。境界は docs/specs/launch.md の「境界」。
// このフォルダには、ほかに、Archon に渡す設定の仕組みの側（archon-config.yaml）、フィクスチャを動かす workflow-test.ts、Archon を入れる install-archon.ts を置く（役は、それぞれの頭）。
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { expand } from "../expand/expand";

const repo = join(import.meta.dir, "../..");
// 環境変数は、呼び出し元の値をそのまま渡す。認証と Claude Code の設定フォルダは、呼び出し元が決めた物だからである（docs/specs/launch.md の「環境変数、向け直す場所、展開」）。
// 替えるのは、Archon の実行状態を置く Archon のホームだけ（理由は、同じ「環境変数、向け直す場所、展開」）。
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
// 入っている版のほうが新しければ、入れる 1 行を出さない。この写しは古く（会話に残った古いスキルが指す写しなど）、打つと、新しい写しが使う Archon を古い版に戻すため。
const newer = installed !== undefined && /^v\d+\.\d+\.\d+/.test(installed) && Bun.semver.order(installed, pinned) > 0;
const advice = newer ? "; this copy of arsenal is older than the installed archon: use the newer copy (in a conversation, reload plugins)" : install;
if (installed !== pinned) fail("version-mismatch", `ARCHON_VERSION pins ${pinned}, but the installed archon is ${installed ?? "unknown"}${why}${advice}`);

// 呼び出し元の引数の後ろ（`--` があれば、その前）に足す。Archon は、重なったオプションの後ろの値を使い、`--` の後ろはオプションとして読まない。
// 渡すのは、リポジトリではなく、動かす直前に作った展開先と、展開がその中に作った設定である（docs/specs/launch.md の「環境変数、向け直す場所、展開」）。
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
}
const child = Bun.spawn(["archon", ...args], { env, stdio: ["inherit", "inherit", "inherit"] });
process.exit(await child.exited);
