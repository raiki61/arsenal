// 言い直しの 1 回分（INPUTS_RESTATED）を、機械の照合と、手段の漏れの判定（INPUTS_LEAK）で確かめ、前の回までの結果（INPUTS_PREV。最初の回は空）に重ねて返す。
// 問題の無い答えの行は、後の回では差し替えない（clean）。軽い問題だけの行は、直近の答えを残し（soft）、残った問題を unchecked に付けて accepted に入れる。どの回にも重い問題の無い答えが無かった行が missing である。
// accepted に入れる行が名指した元の行（arises_from）が、accepted に残らないか、残った答えと合わなければ、名指しを 0 にし、その訳を unchecked に足す。1 回目でも、元の行だけが重い問題で落ちれば起きる。
// 出力に残すのは、繰り返しを止めるかを決める done、round と、言い直す AI のプロンプトに入れる rejection、fields と、結果の全部を書いたファイルのパス（path。訳は run-file.ts）だけにする。
// fields（決まった行の分野の文）を渡すのは、後の回で言い直す行の分野を、決まった行と同じ文にさせるため。言い回しが違うと、同じ分野の地図が何枚もできた（issue #193）。
import { identifiers, type MeansWord, meansIn, namesIn } from "./names";
import { readRunFile, writeRunFile } from "./run-file";

type Restated = { n: number; problem: string; activity: string; field: string; proposed: string; arises_from: number; queries: string[]; deps: string[] };
type Problem = { msg: string; soft: boolean };
type Names = { lines: { n: number; where: string; text: string }[]; own_names: string[]; means_words: MeansWord[] };
type Dep = { name: string; version: string; ecosystem: string };
const blank = (s: unknown) => typeof s !== "string" || s.trim() === "";
function fields(c: Restated, own: string[], names: Names, deps: Dep[], add: (n: number, msg: string, soft?: boolean) => void) {
  if (c.queries.length < 1 || c.queries.length > 3) add(c.n, "queries must be 1 to 3 strings");
  for (const [key, text] of [["problem", c.problem], ["activity", c.activity], ["field", c.field], ...c.queries.map((q) => ["queries", q])] as [string, string][]) {
    if (blank(text)) add(c.n, `${key} is empty`);
    const found = namesIn(text, own);
    if (found.length) add(c.n, `${key} has names of the target ${JSON.stringify(found)}`);
    const words = meansIn(text, names.means_words);
    if (words.length)
      add(
        c.n,
        `${key} has words of the means ${JSON.stringify(words.map((w) => w.word))}`,
        words.every((w) => w.kind === "ja"),
      );
  }
  const stray = c.deps.filter((d) => !deps.some((dep) => dep.name.toLowerCase() === d.toLowerCase()));
  if (stray.length) add(c.n, `deps ${JSON.stringify(stray)} are not in the dependency list`);
}
// 重い問題（soft: false）は行を差し戻し、どの回の答えにも残れば行を落とす。対象の名前を重くするのは、検索語が外のサービスに出るため。
// 軽い問題（soft: true）だけの答えは、印を付けて比べに進める。漢字かカタカナの手段の語は、問題そのものの語であることが多く、重くしたときは、落ちた行の多くがこれで落ちた。
function problems(classes: Restated[], names: Names, deps: Dep[]) {
  const count = names.lines.length;
  const byN = new Map<number, Problem[]>();
  const add = (n: number, msg: string, soft = false) => byN.set(n, [...(byN.get(n) ?? []), { msg: `line ${n}: ${msg}`, soft }]);
  const third = new Set(deps.flatMap((d) => [d.name, d.version, ...identifiers(d.name)]).map((x) => x.toLowerCase())); // 依存の名前と版は、世の中の物の名前で、対象の名前でない
  const own = names.own_names.filter((name) => !third.has(name.toLowerCase()));
  const rows = new Map<number, Restated>();
  const stray = classes.filter((c) => !names.lines.some((l) => l.n === c.n)).map((c) => `an entry names line ${JSON.stringify(c.n)}, which is not a request line (1 to ${count})`);
  for (const c of classes.filter((c) => names.lines.some((l) => l.n === c.n))) {
    if (rows.has(c.n)) add(c.n, "a second entry for the same line");
    rows.set(c.n, rows.get(c.n) ?? c);
    fields(c, own, names, deps, add);
  }
  for (const { n } of names.lines) if (!rows.has(n)) add(n, "no entry (give one entry for every request line)");
  origins(rows, count, add);
  return { byN, rows, stray };
}
// 返すのは、名指し（arises_from）が rows の中の元の行の答えに合わない訳。同じ回の答えにも、回をまたいで決まった行にも使う。
function misfit(c: Restated, rows: Map<number, Restated>): string {
  const origin = rows.get(c.arises_from);
  if (origin === undefined) return `arises_from names line ${c.arises_from}, which has no entry`;
  if (blank(origin.proposed)) return `arises_from names line ${c.arises_from}, which proposes no means`;
  return origin.arises_from === c.n ? `arises_from names line ${c.arises_from}, whose arises_from names line ${c.n} back (one of the two must be 0)` : "";
}
function origins(rows: Map<number, Restated>, count: number, add: (n: number, msg: string) => void) {
  for (const [n, c] of rows) {
    const from = c.arises_from;
    if (!Number.isInteger(from) || from < 0 || from > count || from === n) add(n, `arises_from must be 0 or the number of another line, 1 to ${count}`);
    else if (from > 0 && misfit(c, rows)) add(n, misfit(c, rows));
  }
}

type Soft = { c: Restated; problems: string[] };
type State = { round: number; clean: Record<string, Restated>; soft: Record<string, Soft>; rejection: string[] };
const read = (name: string) => JSON.parse(process.env[name] || "null") ?? fail(`${name} is not set.`);
const restated: { classes: Restated[] } = read("INPUTS_RESTATED");
const leak: { items: { n: number; presupposes: boolean; why: string }[] } = read("INPUTS_LEAK");
const names: Names = read("INPUTS_NAMES");
const deps: Dep[] = read("INPUTS_DEPS").deps;
// 最初の回は、前の回の出力が無い（空の字が渡る）。2 回目からは、前の回の出力の JSON が渡る（検証 34）。
const before: { path: string } | null = JSON.parse(process.env.INPUTS_PREV || "null");
const prev: State = before ? readRunFile(before.path || fail("INPUTS_PREV has no path.")) : { round: 0, clean: {}, soft: {}, rejection: [] };
function fail(why: string): never {
  throw new Error(`check-restate: ${why}`);
}
const round = prev.round + 1;
const { byN, rows, stray } = problems(restated.classes, names, deps);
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
const settled = new Map(names.lines.flatMap(({ n }) => (clean[n] ? [[n, clean[n]] as const] : soft[n] ? [[n, soft[n].c] as const] : [])));
const unlink = (c: Restated) => (c.arises_from > 0 && misfit(c, settled) ? `line ${c.n}: ${misfit(c, settled)} among the accepted answers; compared on its own` : "");
const accept = (c: Restated, where: string, problems: string[]) => (unlink(c) ? { ...c, arises_from: 0, where, unchecked: [...problems, unlink(c)] } : { ...c, where, unchecked: problems });
const accepted = names.lines.flatMap(({ n, where }) => {
  const c = settled.get(n);
  return c ? [accept(c, where, soft[n] && !clean[n] ? soft[n].problems : [])] : [];
});
const missing = names.lines.filter(({ n }) => !settled.has(n)).map(({ n }) => ({ n, why: `restate gave up after round ${round}: ${msgs(n).join(" / ")}` }));
const now = [...stray, ...names.lines.filter(({ n }) => !clean[n]).flatMap(({ n }) => msgs(n))];
const rejection = [...prev.rejection, ...now.map((m) => `round ${round}: ${m}`)];
// process.exit を呼ばない（訳は run-file.ts の頭）
const done = names.lines.every(({ n }) => clean[n]);
const path = writeRunFile("restate", `round-${round}.json`, { done, round, clean, soft, accepted, missing, rejection });
const settledFields = [...new Set(names.lines.flatMap(({ n }) => (clean[n] ? [clean[n].field] : [])))];
process.stdout.write(JSON.stringify({ done, round, rejection, fields: settledFields, path }));
