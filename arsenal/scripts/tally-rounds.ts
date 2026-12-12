// 繰り返しの回ごとの出力（with: の rounds。INPUTS_ROUNDS）を、回の順に並べ、回ごとの数と、止まった訳を足して返す。
// rounds は、Archon が札で集めた配列で、1 件が { loop: [{ iteration }], value } の形（Archon の文書 reference/workflow-language.md の「Binding every output of a type」）。
// value の形は、置き場の output-types.yaml の札 simplify-round。止まった訳は、最後の回の指摘から決める: その回に直した中心の実のある指摘が残れば（回数の上限に届いた）limit、
// 実のある指摘が 0 なら trivial、中心の実のある指摘が直さずに残れば declined、端にだけ残れば edge。続けるかの決め方と中心の決め方は、繰り返しを止める数え方と同じ物（finding.ts。パスの指定は INPUTS_PATHS）を使う。
// 最後の回の、直さずに残った実のある指摘は、left に並べる。道具を呼べなかった回があれば、指摘が 0 件に見え、収まったと読み違えるので、失敗させる。
// 失敗の文には、全部の回の直した所を挙げる。直した所は作業ツリーに残るため。
import { fixedOnCore, onCore, type Round } from "./finding";

type Recorded = { loop: { iteration: number }[]; value: Round };

const records = JSON.parse(process.env.INPUTS_ROUNDS || "null") as Recorded[] | null;
if (!Array.isArray(records) || records.length === 0) throw new Error("tally-rounds: no round was recorded. Check the run with workflow get --verbose.");
const at = (record: Recorded) => {
  const iteration = record.loop.at(-1)?.iteration;
  if (iteration === undefined) throw new Error("tally-rounds: a recorded output is not from a round of the loop.");
  return iteration;
};
// 再開した実行では、済んだ回の出力が、もう一度記録される（同じ文書）。回ごとに 1 件にする。Archon が回ごとに 1 件だけ記録するようになったら外す。
const sorted = [...new Map(records.map((record) => [at(record), record.value])).entries()].sort(([a], [b]) => a - b);
const count = (value: Round, weight: string) => value.findings.filter((f) => f.weight === weight).length;
const missed = sorted.find(([, value]) => value.status !== "done");
if (missed !== undefined) {
  const fixes = sorted.flatMap(([, value]) => value.fixed).join("; ") || "none";
  throw new Error(`tally-rounds: the simplify skill could not be called in round ${missed[0]} (${missed[1].reason}). Fixes of all rounds stay in the working tree: ${fixes}.`);
}
const rounds = sorted.map(([round, value]) => ({ round, substantive: count(value, "substantive"), trivial: count(value, "trivial"), findings: value.findings, fixed: value.fixed }));
const [, last] = sorted.at(-1) as [number, Round];
const left = last.findings.filter((f) => f.weight === "substantive" && !f.applied);
const paths = process.env.INPUTS_PATHS ?? "";
const stopped = last.findings.some(fixedOnCore(paths)) ? "limit" : count(last, "substantive") === 0 ? "trivial" : left.some(onCore(paths)) ? "declined" : "edge";
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ stopped, left, rounds }));
