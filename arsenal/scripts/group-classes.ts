// 言い直しの結果（INPUTS_RESTATED のパスのファイル）を、同じ問題の種類ごとにまとめる。
// 種類を 2 つの形で返す。search は、探す役に渡すので、変更の手段と仕組みを含めない。手段を含む全部（classes）は、ファイル（path）に書く（訳は run-file.ts）。
// fields は、種類の分野の文を重ねずに並べた物で、1 つずつが、地図を作る分野になる。字が同じ文だけを 1 つにするのは、言い直す段に、同じ分野の行には字まで同じ文を書かせているため。
// 別の行の手段から生まれる問題の行（arises_from）は、自分の種類に加えて、元の行の種類にも、level を origin にして入れる。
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
// process.exit を呼ばない（訳は run-file.ts の頭）
const fields = [...new Set(classes.map((c) => c.field))];
process.stdout.write(JSON.stringify({ search, fields, path: writeRunFile("group", "classes.json", { classes }) }));
