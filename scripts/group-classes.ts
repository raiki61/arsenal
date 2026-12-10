// 言い直しの結果（INPUTS_RESTATED の accepted）を、同じ問題の種類ごとにまとめ、探す役に渡す種類（search。手段を含まない）、一般の構造を描く役に渡す種類（problems）、
// 比べる役に渡す種類と依頼の行（classes）を返す。依存の名前は、依存の一覧（INPUTS_DEPS）の版と一緒に渡す。
// 種類は、問題の文を小文字にして空白を詰めた物が同じ行を 1 つにする。別の行（N 行目）の手段から生まれる問題の行は、自分の種類に加えて、N 行目の種類にも、N 行目の水準の行として入れる。
// 違う回で決まった行どうしで、名指した元の行が合わなくなった名指しは外し、notes に書く（同じ回の中の確かめは、言い直しを差し戻すスクリプトがする）。
type Row = { n: number; where: string; problem: string; activity: string; proposed: string; arises_from: number; queries: string[]; deps: string[]; deps_why: string; unchecked: string[] };
type Dep = { name: string; version: string; ecosystem: string; imported_by_touched: boolean };
const read = (name: string) => JSON.parse(process.env[name] || "null") ?? fail(`${name} is not set.`);
function fail(why: string): never {
  throw new Error(`group-classes: ${why}`);
}
const { accepted, missing }: { accepted: Row[]; missing: { n: number; why: string }[] } = read("INPUTS_RESTATED");
if (accepted.length === 0) fail(`no request line was restated without the target's names: ${missing.map((m) => m.why).join(" / ")}`);
const deps: Dep[] = read("INPUTS_DEPS").deps;
const byN = new Map(accepted.map((row) => [row.n, row]));
const notes: string[] = [];
for (const row of accepted) {
  const origin = byN.get(row.arises_from);
  if (row.arises_from === 0 || (origin && origin.proposed.trim() !== "" && origin.arises_from !== row.n)) continue;
  notes.push(`line ${row.n}: arises_from ${row.arises_from} does not fit the answer accepted for that line, so it is compared as a line of its own`);
  row.arises_from = 0;
}
const key = (problem: string) => problem.toLowerCase().replace(/\s+/g, " ").trim();
const keys = [...new Set(accepted.map((row) => key(row.problem)))];
const idOf = (row: Row) => `c${keys.indexOf(key(row.problem)) + 1}`;
const classes = keys.map((k, i) => {
  const rows = accepted.filter((row) => key(row.problem) === k);
  const own = rows.map((r) => ({ n: r.n, where: r.where, proposed: r.proposed, level: "line", arises_from: r.arises_from }));
  const inner = accepted.filter((r) => r.arises_from > 0 && idOf(byN.get(r.arises_from) as Row) === `c${i + 1}` && key(r.problem) !== k);
  const origin = inner.map((r) => ({ n: r.n, where: r.where, proposed: r.proposed, level: "origin", arises_from: r.arises_from, problem: r.problem }));
  const names = [...new Set(rows.flatMap((r) => r.deps.map((d) => d.toLowerCase())))];
  const first = rows[0] as Row;
  const picked = deps.filter((d) => names.includes(d.name.toLowerCase()));
  return { id: `c${i + 1}`, problem: first.problem, activity: first.activity, queries: first.queries, deps: picked, members: [...own, ...origin] };
});
const search = classes.map(({ id, problem, activity, queries, deps }) => ({ id, problem, activity, queries, deps }));
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ search, problems: classes.map(({ id, problem }) => ({ id, problem })), classes, notes }));

export {}; // モジュールにして、ほかのスクリプトと名前をぶつけない
