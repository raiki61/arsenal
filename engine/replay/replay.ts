// 実行の再生の入口。実行の番号を受け取り、その実行を流れの図の上で再生する 1 枚の HTML を、標準出力に書く。番号を省くと、いまの場所のプロジェクトの直近の実行にする（選んだ番号を標準エラーに出す）。
// 使い方: bun engine/replay/replay.ts [<run-id>] > replay.html（置き場所は、使う人が決める。実行ごとの物なので、リポジトリには置かない）
// 実行のたびに自動では作らない。Archon はどの実行でも記録を残すので、見たいときに後から作れる（記録は、実行が終わってから既定で 14 日で消える。Archon の文書 reference/configuration.md の Run-file retention）。
// 実行の記録は、起動スクリプト（engine/launch/arsenal.ts）を通して Archon に聞く（Archon の実行状態の置き場を知っているのは、起動スクリプトだけ）。
// 図は、今のワークフローの定義から組む（実行した時点の定義の写しは、Archon の内部の置き場にしか無いため）。位置は、流れの図の位置の控え（docs/flows/<名前>.json）から引く。
// 入れた日: 2026-12-10
// 外す条件: Archon が、実行の記録を流れの上で見せる道具を持ったとき。
import { join } from "node:path";
import { load } from "../figure/figure";
import { page } from "./page";
import { type Row, type Run, timeline } from "./timeline";

const repo = join(import.meta.dir, "../..");
if (process.argv.length > 3) {
  console.error("usage: bun engine/replay/replay.ts [<run-id>] > replay.html");
  process.exit(2);
}
// 起動スクリプトに、Archon のコマンドを渡して、標準出力を受け取る。失敗したら、Archon の言い分を出して止める。
const archon = (...args: string[]) => {
  const child = Bun.spawnSync(["bun", join(repo, "engine/launch/arsenal.ts"), ...args], { stdout: "pipe", stderr: "pipe" });
  if (child.exitCode !== 0) {
    console.error(`replay: archon ${args.join(" ")} failed (exit ${child.exitCode}): ${child.stderr.toString().trim() || child.stdout.toString().trim()}`);
    process.exit(1);
  }
  return child.stdout.toString();
};
// 番号を省いたら、いまの場所のプロジェクトの直近の実行（workflow runs は、新しい順に返す）
const latest = () => {
  const found = (JSON.parse(archon("workflow", "runs", "--json", "--limit", "1")) as { runs?: { id: string }[] }).runs?.[0]?.id;
  if (found === undefined) {
    console.error("replay: this project has no runs; pass a run id");
    process.exit(1);
  }
  console.error(`replay: the latest run of this project, ${found}`);
  return found;
};
const id = process.argv[2] ?? latest();
const run = JSON.parse(archon("workflow", "get", id, "--json", "--verbose")) as Run;
const rows = archon("workflow", "logs", id)
  .split("\n")
  .filter((line) => line.trim() !== "")
  .map((line) => JSON.parse(line) as Row);
try {
  const figure = load(repo, run.workflow_name); // 位置は、組んだ位置の控えから引く（配置の道具の無い、プラグインで入れた環境でも動く）
  process.stdout.write(page(figure, timeline(repo, id, run, rows)));
} catch (error) {
  console.error(`replay: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
