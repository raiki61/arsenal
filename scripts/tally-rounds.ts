// 繰り返しの回ごとの出力（with: の rounds。INPUTS_ROUNDS）を、回の順に並べ、止まった訳（with: の why。INPUTS_WHY）を足して返す。
// rounds は、Archon が札で集めた配列で、1 件が { loop: [{ iteration }], value } の形（Archon の文書 reference/workflow-language.md の「Binding every output of a type」）。
// value の形は、根の output-types.yaml の札 simplify-round。why が空なら、止める訳が出ないまま回数の上限に届いたとして limit にする。
export {}; // 読み込みの無いファイルは、型と変数の名前がほかのスクリプトと同じ所に置かれる（TypeScript の決まり）ので、ファイルごとに分ける

type Finding = { path: string; place: string; weight: string };
type Round = { findings: Finding[]; fixed: string[] };
type Recorded = { loop: { iteration: number }[]; value: Round };

const raw = process.env.INPUTS_ROUNDS ?? "";
const records = JSON.parse(raw === "" ? "null" : raw) as Recorded[] | null;
if (!Array.isArray(records) || records.length === 0) throw new Error("tally-rounds: no round was recorded. Check the run with workflow get --verbose.");
const at = (record: Recorded) => record.loop.at(-1)?.iteration ?? 0;
// 再開した実行では、済んだ回の出力が、もう一度記録される（同じ文書）。回ごとに 1 件にする。
const rounds = [...new Map(records.map((record) => [at(record), record.value])).entries()]
  .sort(([a], [b]) => a - b)
  .map(([round, { findings, fixed }]) => ({
    round,
    substantive: findings.filter((f) => f.weight === "substantive").length,
    trivial: findings.filter((f) => f.weight === "trivial").length,
    findings: findings.map(({ path, place, weight }) => ({ path, place, weight })),
    fixed,
  }));
const stopped = process.env.INPUTS_WHY || "limit";
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ stopped, rounds }));
