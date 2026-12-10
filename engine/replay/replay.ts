// 実行の再生の入口。実行 ID を受け取り、その実行を流れの図の上で再生する 1 枚の HTML を、標準出力に書く。実行 ID を省くと、いまの場所のプロジェクトの直近の実行にする（選んだ実行 ID を標準エラーに出す）。
// 使い方: bun engine/replay/replay.ts [<run-id>] > replay.html（置き場所は、使う人が決める。実行ごとの物なので、リポジトリには置かない）。失敗したら、終了コードを 0 以外にし、理由を英語で標準エラーに出す（止める所の訳は 1 行。Archon が失敗したら、Archon の言い分をそのまま）。
// 実行のたびに自動では作らない。Archon はどの実行でも記録を残すので、見たいときに後から作れる（記録は、実行が終わってから既定で 14 日で消える。Archon の文書 reference/configuration.md の Run-file retention）。
// 実行の記録は、起動スクリプト（engine/launch/arsenal.ts）を通して Archon に聞く（Archon の実行状態の置き場を知っているのは、起動スクリプトだけ）。読む物と止める所は、timeline.ts の頭にある。
// 直近の実行は、workflow runs の最初の行にする（新しい順に返すことは、検証記録の検証 31）。
// 図は、今のワークフローの定義から組む（実行した時点の定義の写しは、Archon の内部の置き場にしか無いため）。位置は、流れの図の位置の控え（docs/flows/<名前>.json）から引く。
// 足した訳: 流れの図だけでは、実行 1 本で、どのステップに何が渡り、AI が何をして何を返したかが分からず、オーナーが実行を図の上で追えなかった（issue #64）。engine/replay/ のほかのファイルの足した訳も、これである。
// 入れた日: 2026-12-10
// 外す条件: Archon が、実行の記録を流れの上で見せる道具を持ったとき。
import { join } from "node:path";
import { load, Stop } from "../figure/figure";
import { page } from "./page";
import { readLatest, readRows, readRun, timeline } from "./timeline";

const repo = join(import.meta.dir, "../..");
if (process.argv.length > 3) {
  console.error("usage: bun engine/replay/replay.ts [<run-id>] > replay.html");
  process.exit(2);
}
// 起動スクリプトに、Archon のコマンドを渡して、標準出力を受け取る。失敗したら、Archon の言い分を出して止める。
const archon = (...args: string[]) => {
  const child = Bun.spawnSync([process.execPath, join(repo, "engine/launch/arsenal.ts"), ...args], { stdout: "pipe", stderr: "pipe" });
  if (child.exitCode !== 0) {
    console.error(`replay: archon ${args.join(" ")} failed (exit ${child.exitCode}): ${child.stderr.toString().trim() || child.stdout.toString().trim()}`);
    process.exit(1);
  }
  return child.stdout.toString();
};
try {
  const latest = () => {
    const found = readLatest(archon("workflow", "runs", "--json", "--limit", "1"));
    if (found === undefined) throw new Stop("this project has no runs; pass a run id");
    console.error(`replay: the latest run of this project, ${found}`);
    return found;
  };
  const id = process.argv[2] ?? latest();
  const run = readRun(archon("workflow", "get", id, "--json", "--verbose"));
  // 図は、今の定義から組み、位置は組んだ位置の控えから引く（配置の道具の無い、プラグインで入れた環境でも動く）。記録は、図の箱に並べる（扱えない実行は、ここで、その訳を言って止まる）
  const figure = load(repo, run.workflow_name);
  process.stdout.write(await page(figure, timeline(figure, run, readRows(archon("workflow", "logs", id)))));
} catch (error) {
  // 止める所で投げた物（Stop）は、その文だけを出す。ほかの失敗（コードの誤り）は、どこで起きたかが要るので、スタックも出す。Stop が包んだ元（cause）があれば、続けて出す
  const told = (x: unknown): string => (x instanceof Stop ? `${x.message}${x.cause === undefined ? "" : `\ncause: ${told(x.cause)}`}` : x instanceof Error ? (x.stack ?? x.message) : String(x));
  console.error(`replay: ${told(error)}`);
  process.exitCode = 1;
}
