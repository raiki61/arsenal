// 言い直しの結果（INPUTS_RESTATED のパスのファイルの accepted と missing）を、同じ問題の種類ごとにまとめ、手段を含まない種類（search）と、手段と変更の仕組みを含む種類（classes）を作る。
// 依存の名前は、依存の一覧（INPUTS_DEPS）の版と一緒に渡す。
// 返す物: search と、fields（種類の分野の文を、重ねずに種類の順に並べた物。分野ごとに地図を作り、世界のモデルを使う、1 つずつの分野になる）と、classes を書いたファイル（ARTIFACTS_DIR/group/classes.json。中身は { classes }）のパス（path）。classes は実行の入力につれて育つので、ファイルで渡す（run-file.ts）。
// 種類の分野は、種類の最初の行の分野の文にする（問題の文と作業の名と同じ取り方）。分野は、字が同じ文を 1 つにする（言い直す段に、同じ分野の行には字まで同じ文を書かせている）。
// 種類は、問題の文を小文字にして空白を詰めた物が同じ行を 1 つにする。別の行（N 行目。arises_from）の手段から生まれる問題の行は、自分の種類に加えて、N 行目の種類にも、level を origin にして入れる。
// arises_from は、accepted の中の、手段を持つ別の行を指す物として受け取る。
import { readRunFile, writeRunFile } from "./run-file";

type Row = { n: number; where: string; problem: string; activity: string; field: string; proposed: string; arises_from: number; queries: string[]; deps: string[]; unchecked: string[] };
type Dep = { name: string; version: string; ecosystem: string };
const read = (name: string) => JSON.parse(process.env[name] || "null") ?? fail(`${name} is not set.`);
function fail(why: string): never {
  throw new Error(`group-classes: ${why}`);
}
const { accepted, missing }: { accepted: Row[]; missing: { n: number; why: string }[] } = readRunFile(process.env.INPUTS_RESTATED || fail("INPUTS_RESTATED is not set."));
if (accepted.length === 0) fail(`no request line was restated without the target's names: ${missing.map((m) => m.why).join(" / ")}`);
const deps: Dep[] = read("INPUTS_DEPS").deps;
const byN = new Map(accepted.map((row) => [row.n, row]));
const key = (problem: string) => problem.toLowerCase().replace(/\s+/g, " ").trim();
const keys = [...new Set(accepted.map((row) => key(row.problem)))];
const idOf = (row: Row | undefined) => (row ? `c${keys.indexOf(key(row.problem)) + 1}` : "");
const classes = keys.map((k, i) => {
  const rows = accepted.filter((row) => key(row.problem) === k);
  const own = rows.map((r) => ({ n: r.n, where: r.where, proposed: r.proposed, level: "line", arises_from: r.arises_from }));
  const inner = accepted.filter((r) => r.arises_from > 0 && idOf(byN.get(r.arises_from)) === `c${i + 1}` && key(r.problem) !== k);
  const origin = inner.map((r) => ({ n: r.n, where: r.where, proposed: r.proposed, level: "origin", arises_from: r.arises_from, problem: r.problem }));
  const names = [...new Set(rows.flatMap((r) => r.deps.map((d) => d.toLowerCase())))];
  const first = rows[0] as Row;
  const picked = deps.filter((d) => names.includes(d.name.toLowerCase()));
  return { id: `c${i + 1}`, problem: first.problem, activity: first.activity, field: first.field, queries: first.queries, deps: picked, members: [...own, ...origin] };
});
const search = classes.map(({ id, problem, activity, queries, deps }) => ({ id, problem, activity, queries, deps }));
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
const fields = [...new Set(classes.map((c) => c.field))];
process.stdout.write(JSON.stringify({ search, fields, path: writeRunFile("group", "classes.json", { classes }) }));
