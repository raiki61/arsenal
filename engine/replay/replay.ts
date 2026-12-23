// 実行の再生の入口。実行 ID を受け取り、その実行を流れの図の上で再生する 1 枚の HTML を、標準出力に書く。
// 使い方: bun engine/replay/replay.ts <run-id> > replay.html（置き場所は、使う人が決める。実行ごとの物なので、リポジトリには置かない）。失敗したら、終了コードを 0 以外にし、理由を英語で標準エラーに出す（止める所の訳は 1 行。Archon が失敗したら、Archon の言い分をそのまま）。
// 実行のたびに自動では作らない。Archon はどの実行でも記録を残すので、見たいときに後から作れる（記録は、実行が終わってから既定で 14 日で消える。Archon の文書 reference/configuration.md の Run-file retention）。
// ほかのワークフローを呼んだ段があれば、その子の実行の記録も（子がさらに呼んでいれば、その先も）同じく聞き、図の枠の中に並べる（timeline.ts の頭）。
// 実行の記録は、起動スクリプト（engine/launch/arsenal.ts）を通して Archon に聞く（Archon の実行状態の置き場を知っているのは、起動スクリプトだけ）。読む物は archon.ts の頭に、止める所は timeline.ts と archon.ts の頭にある。
// 図は、今のワークフローの定義から組む（実行した時点の定義の写しは、Archon の内部の置き場にしか無いため）。位置は、流れの図の位置の控え（docs/flows/<名前>.json）から引く。
// 足した訳: 流れの図だけでは、実行 1 本で、どのステップに何が渡り、AI が何をして何を返したかが分からず、オーナーが実行を図の上で追えなかった（issue #64）。engine/replay/ のほかのファイルの足した訳も、これである。
// 入れた日: 2026-12-10
// 外す条件: Archon が、実行の記録を流れの上で見せる道具を持ったとき。
import { join } from "node:path";
import { Stop } from "../common/stop";
import type { Figure } from "../figure/figure";
import { load } from "../figure/load";
import { type Row, type Run, readRows, readRun, readSubRuns } from "./archon";
import { page } from "./page";
import { type Calls, timeline } from "./timeline";

const repo = join(import.meta.dir, "../..");
if (process.argv.length !== 3) {
  console.error("usage: bun engine/replay/replay.ts <run-id> > replay.html");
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
  const read = (id: string) => ({ id, run: readRun(archon("workflow", "get", id, "--json", "--verbose")), rows: readRows(archon("workflow", "logs", id)) });
  const { run, rows } = read(process.argv[2]);
  // 図は、今の定義から組み、位置は組んだ位置の控えから引く（配置の道具の無い、プラグインで入れた環境でも動く）。記録は、図の箱に並べる（扱えない実行は、ここで、その訳を言って止まる）
  const figure = load(repo, run.workflow_name);
  // 実行の一覧は、fan_out の無い呼び出しがあるときだけ、1 度だけ聞く。打った場所のプロジェクトに限らず、全部の実行を聞く（--all。対象のリポジトリの外で打つと、子の実行が見つからなかった。issue #254）。
  // 件数の上限は、記録が残る 14 日の分が入る数にする（2026-12-23 に、1 台の全部のプロジェクトの 17 日分が 1,651 件だった。1,000 件では 9 日分しか入らない）。漏れたら、readSubRuns が止める
  let listing: string | undefined;
  const listed = () => (listing ??= archon("workflow", "runs", "--json", "--all", "--limit", "5000"));
  // 実行 1 つ（id。ワークフロー name）が、ほかのワークフローを呼んだ枠の、子の実行。項目が空だったか、まだ動いていない段は、子の実行が無い（fanOutOutcome は、項目が空なら書かれない。Archon の文書 reference/workflow-language.md）。
  // fan_out の付いた枠は、呼んだ実行の要約の fanOutOutcome から引く。fan_out の無い枠は、実行の一覧の parent_run_id から引く（readSubRuns）。一覧からは、どの段が呼んだかが分からないので、
  // 同じワークフローを fan_out の無い 2 つ以上の段で呼ぶ実行は、結べずに止める。飛ばした段には、子の実行が無い（動いたのに見つからなければ、readSubRuns が止める）。
  // 子の実行がさらに呼んだ枠（枠の id が、呼んだ枠の id と / で始まる）は、枠の id を子から見た物にして、子の実行ごとに同じ事を繰り返す
  const callsOf = (name: string, id: string, run: Run, rows: Row[], frames: Figure["frames"]): Calls => {
    const calls: Calls = new Map();
    const plain = frames.filter((frame) => frame.kind === "workflow" && frame.each === undefined && !frame.id.includes("/"));
    for (const frame of frames) {
      if (frame.kind !== "workflow" || frame.id.includes("/")) continue;
      const inner = frames.filter((other) => other.id.startsWith(`${frame.id}/`)).map((other) => ({ ...other, id: other.id.slice(frame.id.length + 1) }));
      let children = run.nodes.find((node) => node.nodeId === frame.id)?.children ?? [];
      if (frame.each === undefined) {
        if (plain.filter((other) => other.kind === "workflow" && other.workflow === frame.workflow).length > 1)
          throw new Stop(`${name}: more than one node calls ${frame.workflow} without fan_out; the replay cannot tell their child runs apart`);
        children = readSubRuns(listed(), id, rows, frame.id, frame.workflow);
        if (children.length > 1) throw new Stop(`${name}: node ${frame.id} has ${children.length} child runs of ${frame.workflow}; the replay cannot tell which one the node ran`);
      }
      calls.set(
        frame.id,
        children.map((child) => {
          const got = read(child);
          return { ...got, calls: callsOf(frame.workflow, child, got.run, got.rows, inner) };
        }),
      );
    }
    return calls;
  };
  const calls = callsOf(run.workflow_name, process.argv[2], run, rows, figure.frames);
  process.stdout.write(await page(figure, timeline(figure, run, rows, calls)));
} catch (error) {
  // 止める所で投げた物（Stop）は、その文だけを出す。ほかの失敗（コードの誤り）は、どこで起きたかが要るので、スタックも出す。Stop が包んだ元（cause）があれば、続けて出す
  const told = (x: unknown): string => (x instanceof Stop ? `${x.message}${x.cause === undefined ? "" : `\ncause: ${told(x.cause)}`}` : x instanceof Error ? (x.stack ?? x.message) : String(x));
  console.error(`replay: ${told(error)}`);
  process.exitCode = 1;
}
