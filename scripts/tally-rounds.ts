// 繰り返しの回ごとの出力（with: の rounds。INPUTS_ROUNDS）を、回の順に並べ、止まった訳を足して返す。
// rounds は、Archon が札で集めた配列で、1 件が { loop: [{ iteration }], value } の形（Archon の文書 reference/workflow-language.md の「Binding every output of a type」）。
// value は、指摘の数（substantive、trivial）と直した所（fixed）と、道具を呼べたか（status）を持つ。
// 止まった訳: 最後の回の実のある指摘が 0 なら settled（収まった）、そうでなければ limit（回数の上限）。
// 道具を呼べなかった回があれば、失敗させる。指摘が 0 件に見え、収まったと読み違えるため。
type Round = { status: string; reason: string; substantive: number; trivial: number; fixed: string[] };
type Recorded = { loop: { iteration: number }[]; value: Round };

const raw = process.env.INPUTS_ROUNDS ?? "";
const records = JSON.parse(raw === "" ? "null" : raw) as Recorded[] | null;
if (!Array.isArray(records) || records.length === 0) throw new Error("tally-rounds: no round was recorded. Check the run with workflow get --verbose.");
const at = (record: Recorded) => record.loop.at(-1)?.iteration ?? 0;
// 再開した実行では、済んだ回の出力が、もう一度記録される（同じ文書）。回ごとに 1 件にする。
const rounds = [...new Map(records.map((record) => [at(record), record.value])).entries()].sort(([a], [b]) => a - b).map(([round, value]) => ({ round, ...value }));
const missed = rounds.filter((round) => round.status !== "done");
if (missed.length > 0) throw new Error(`tally-rounds: the simplify skill could not be called in round ${missed.map((round) => `${round.round} (${round.reason})`).join(", ")}.`);
const last = rounds.at(-1);
const stopped = last !== undefined && last.substantive === 0 ? "settled" : "limit";
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ stopped, rounds: rounds.map(({ round, substantive, trivial, fixed }) => ({ round, substantive, trivial, fixed })) }));
