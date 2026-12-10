// 繰り返しの回ごとの出力（with: の rounds。INPUTS_ROUNDS）を、回の順に並べ、止まった訳を足して返す。
// rounds は、Archon が札で集めた配列で、1 件が { loop: [{ iteration }], value } の形（Archon の文書 reference/workflow-language.md の「Binding every output of a type」）。
// value の形は、根の output-types.yaml の札 simplify-round。止まった訳は、最後の回で決める: 中心の実のある指摘が 0 で、実のある指摘も 0 なら trivial、
// 端にだけ残れば edge、中心に残れば（回数の上限に届いた）limit。道具を呼べなかった回があれば、指摘が 0 件に見え、収まったと読み違えるので、失敗させる。
export {}; // 読み込みの無いファイルは、型と変数の名前がほかのスクリプトと同じ所に置かれる（TypeScript の決まり）ので、ファイルごとに分ける

type Finding = { path: string; place: string; weight: string };
type Round = { status: string; reason: string; findings: Finding[]; core_substantive: number; fixed: string[] };
type Recorded = { loop: { iteration: number }[]; value: Round };

const raw = process.env.INPUTS_ROUNDS ?? "";
const records = JSON.parse(raw === "" ? "null" : raw) as Recorded[] | null;
if (!Array.isArray(records) || records.length === 0) throw new Error("tally-rounds: no round was recorded. Check the run with workflow get --verbose.");
const at = (record: Recorded) => record.loop.at(-1)?.iteration ?? 0;
// 再開した実行では、済んだ回の出力が、もう一度記録される（同じ文書）。回ごとに 1 件にする。
const sorted = [...new Map(records.map((record) => [at(record), record.value])).entries()].sort(([a], [b]) => a - b);
const missed = sorted.filter(([, value]) => value.status !== "done");
if (missed.length > 0) throw new Error(`tally-rounds: the simplify skill could not be called in round ${missed.map(([round, value]) => `${round} (${value.reason})`).join(", ")}.`);
const rounds = sorted.map(([round, { findings, core_substantive, fixed }]) => ({
  round,
  substantive: findings.filter((f) => f.weight === "substantive").length,
  trivial: findings.filter((f) => f.weight === "trivial").length,
  core_substantive,
  findings: findings.map(({ path, place, weight }) => ({ path, place, weight })),
  fixed,
}));
const last = rounds[rounds.length - 1];
const stopped = last === undefined || last.core_substantive > 0 ? "limit" : last.substantive === 0 ? "trivial" : "edge";
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ stopped, rounds }));
