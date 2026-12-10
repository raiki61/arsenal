// 繰り返しの回ごとの出力（with: の rounds。INPUTS_ROUNDS）を、回の順に並べ、回ごとの数と、止まった訳を足して返す。
// rounds は、Archon が札で集めた配列で、1 件が { loop: [{ iteration }], value } の形（Archon の文書 reference/workflow-language.md の「Binding every output of a type」）。
// value の形は、根の output-types.yaml の札 simplify-round。止まった訳は、最後の回の指摘から数え直して決める: 中心の実のある指摘が 0 で、実のある指摘も 0 なら trivial、
// 端にだけ残れば edge、中心に残れば（回数の上限に届いた）limit。数え直した数が、回が申告した core_substantive と違えば、止める判断の元が誤っていたので失敗させる。
// 道具を呼べなかった回があれば、指摘が 0 件に見え、収まったと読み違えるので、失敗させる。どちらも、それまでの回の直しは作業ツリーに残る。
export {}; // 読み込みの無いファイルは、型と変数の名前がほかのスクリプトと同じ所に置かれる（TypeScript の決まり）ので、ファイルごとに分ける

type Finding = { path: string; place: "core" | "edge"; weight: "substantive" | "trivial"; problem: string };
type Round = { status: "done" | "tool-not-called"; reason: string; findings: Finding[]; core_substantive: number; fixed: string[] };
type Recorded = { loop: { iteration: number }[]; value: Round };

const records = JSON.parse(process.env.INPUTS_ROUNDS || "null") as Recorded[] | null;
if (!Array.isArray(records) || records.length === 0) throw new Error("tally-rounds: no round was recorded. Check the run with workflow get --verbose.");
const at = (record: Recorded) => {
  const iteration = record.loop.at(-1)?.iteration;
  if (iteration === undefined) throw new Error("tally-rounds: a recorded output is not from a round of the loop.");
  return iteration;
};
// 再開した実行では、済んだ回の出力が、もう一度記録される（同じ文書）。回ごとに 1 件にする。
const sorted = [...new Map(records.map((record) => [at(record), record.value])).entries()].sort(([a], [b]) => a - b);
const count = (value: Round, weight: string, place?: string) => value.findings.filter((f) => f.weight === weight && (place === undefined || f.place === place)).length;
const fixedBefore = (upTo: number) => sorted.flatMap(([round, value]) => (round < upTo ? value.fixed : []));
for (const [round, value] of sorted) {
  const left = ` Fixes of earlier rounds stay in the working tree: ${fixedBefore(round).join("; ") || "none"}.`;
  if (value.status !== "done") throw new Error(`tally-rounds: the simplify skill could not be called in round ${round} (${value.reason}).${left}`);
  const core = count(value, "substantive", "core");
  if (value.core_substantive !== core) throw new Error(`tally-rounds: round ${round} reported ${value.core_substantive} substantive findings on the core, but its findings have ${core}.${left}`);
}
const rounds = sorted.map(([round, value]) => ({ round, substantive: count(value, "substantive"), trivial: count(value, "trivial"), findings: value.findings, fixed: value.fixed }));
const [, last] = sorted[sorted.length - 1] as [number, Round];
const stopped = count(last, "substantive", "core") > 0 ? "limit" : count(last, "substantive") === 0 ? "trivial" : "edge";
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ stopped, rounds }));
