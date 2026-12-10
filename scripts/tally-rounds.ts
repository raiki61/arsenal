// 繰り返しの回ごとの出力（with: の rounds。INPUTS_ROUNDS）を、回の順に並べ、回ごとの数と、止まった訳を足して返す。
// rounds は、Archon が札で集めた配列で、1 件が { loop: [{ iteration }], value } の形（Archon の文書 reference/workflow-language.md の「Binding every output of a type」）。
// value の形は、根の output-types.yaml の札 simplify-round。止まった訳は、最後の回の指摘から数え直して決める: 実のある指摘が 0 なら trivial、
// 端にだけ残れば edge、中心に残れば（回数の上限に届いた）limit。回の出力が食い違えば、失敗させる（止める判断の元か、回の申告が誤っているため）:
// 道具を呼べなかった回（指摘が 0 件に見え、収まったと読み違える）、状態と理由・指摘・直した所が合わない回、申告した中心の実のある指摘の数が指摘と合わない回、
// その数が 0 なのに後の回がある（その回で止まっていたはず）。失敗の文には、全部の回の直した所を挙げる。直した所は作業ツリーに残るため。
export {}; // 読み込みの無いファイルは、型と変数の名前がほかのスクリプトと同じ所に置かれる（TypeScript の決まり）ので、ファイルごとに分ける

type Finding = { path: string; place: "core" | "edge"; weight: "substantive" | "trivial"; problem: string; applied: boolean };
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
const left = ` Fixes of all rounds stay in the working tree: ${sorted.flatMap(([, value]) => value.fixed).join("; ") || "none"}.`;
const fail = (why: string): never => {
  throw new Error(`tally-rounds: ${why}${left}`);
};
sorted.forEach(([round, value], i) => {
  if (value.status !== "done") fail(`the simplify skill could not be called in round ${round} (${value.reason}).`);
  if (value.reason !== "") fail(`round ${round} is done but gives a reason (${value.reason}).`);
  const core = count(value, "substantive", "core");
  if (value.core_substantive !== core) fail(`round ${round} reported ${value.core_substantive} substantive findings on the core, but its findings have ${core}.`);
  if (core === 0 && i < sorted.length - 1) fail(`round ${round} had no substantive finding on the core, but the loop went on.`);
});
const rounds = sorted.map(([round, value]) => ({ round, substantive: count(value, "substantive"), trivial: count(value, "trivial"), findings: value.findings, fixed: value.fixed }));
const [, last] = sorted[sorted.length - 1] as [number, Round];
const stopped = count(last, "substantive", "core") > 0 ? "limit" : count(last, "substantive") === 0 ? "trivial" : "edge";
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ stopped, rounds }));
