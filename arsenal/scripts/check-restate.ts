// 言い直しの 1 回分（INPUTS_RESTATED）を、機械の照合と、2 人目の読み手の答え（INPUTS_LEAK）で確かめ、前の回までの結果（INPUTS_PREV。最初の回は空）に重ねて返す。
// 受け取る物: 依頼の行と対象の名前と手段の語（INPUTS_NAMES）、依存の一覧（INPUTS_DEPS）。問題の重い軽いは restate-problems.ts。
// 問題の無い行は、その回の答えで決まり、後の回では差し替えない（clean）。軽い問題だけの行は、直近の答えを残す（soft）。どの回の後でも、その時点の結果を返す:
//   accepted は、決まった行と、軽い問題だけの答えがどれかの回にあった行（直近のその答えと、残った問題を unchecked に）。missing は、どの回にも重い問題の無い答えが無かった行。done は、全部の行が決まったとき。
// rejection は、次の回の言い直しに渡す、差し戻した訳の全部（前の回の分を含む）である。
import { type Dep, type Names, type Problem, problems, type Restated } from "./restate-problems";

type Soft = { c: Restated; problems: string[] };
type State = { round: number; clean: Record<string, Restated>; soft: Record<string, Soft>; rejection: string[] };
const read = (name: string) => JSON.parse(process.env[name] || "null");
const restated: { classes: Restated[] } = read("INPUTS_RESTATED") ?? fail("INPUTS_RESTATED is not set.");
const leak: { items: { n: number; presupposes: boolean; why: string }[] } = read("INPUTS_LEAK") ?? fail("INPUTS_LEAK is not set.");
const names: Names = read("INPUTS_NAMES") ?? fail("INPUTS_NAMES is not set.");
const deps: Dep[] = (read("INPUTS_DEPS") ?? fail("INPUTS_DEPS is not set.")).deps;
const prev: State = read("INPUTS_PREV") ?? { round: 0, clean: {}, soft: {}, rejection: [] };
function fail(why: string): never {
  throw new Error(`check-restate: ${why}`);
}
const round = prev.round + 1;
const { byN, rows } = problems(restated.classes, names, deps);
const hard = (n: number) => (byN.get(n) ?? []).some((p) => !p.soft);
const add = (n: number, msg: string) => byN.set(n, [...(byN.get(n) ?? []), { msg: `line ${n}: ${msg}`, soft: true }]);
for (const { n } of names.lines.filter((l) => rows.has(l.n) && !hard(l.n))) {
  const item = leak.items.find((i) => i.n === n);
  if (!item) add(n, "the second reader did not answer for this line");
  else if (item.presupposes) add(n, `the problem class presupposes the means (a second reader): ${item.why || "no reason given"}`);
}
const clean = { ...prev.clean };
const soft = { ...prev.soft };
const msgs = (n: number) => (byN.get(n) ?? []).map((p: Problem) => p.msg);
for (const { n } of names.lines.filter((l) => !clean[l.n] && rows.has(l.n) && !hard(l.n))) {
  if (msgs(n).length === 0) clean[n] = rows.get(n) as Restated;
  else soft[n] = { c: rows.get(n) as Restated, problems: msgs(n) };
}
const accepted = names.lines.flatMap(({ n, where }) => (clean[n] ? [{ ...clean[n], where, unchecked: [] }] : soft[n] ? [{ ...soft[n].c, where, unchecked: soft[n].problems }] : []));
const missing = names.lines.filter(({ n }) => !clean[n] && !soft[n]).map(({ n }) => ({ n, why: `restate gave up after round ${round}: ${msgs(n).join(" / ")}` }));
const rejection = [...prev.rejection, ...names.lines.filter(({ n }) => !clean[n]).flatMap(({ n }) => msgs(n).map((m) => `round ${round}: ${m}`))];
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ done: names.lines.every(({ n }) => clean[n]), round, clean, soft, accepted, missing, rejection }));
