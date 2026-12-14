// 言い直しの 1 回分（INPUTS_RESTATED）を、機械の照合と、手段の漏れの判定（INPUTS_LEAK）で確かめ、前の回までの結果（INPUTS_PREV。最初の回は空）に重ねて返す。
// 受け取る物: 変更の仕組みと対象の名前と手段の語（INPUTS_NAMES）、依存の一覧（INPUTS_DEPS）。問題の重い軽いは、下の problems が決める。
// 問題の無い行は、その回の答えで決まり、後の回では差し替えない（clean）。軽い問題だけの行は、直近の答えを残す（soft）。どの回の後でも、その時点の結果を返す:
//   accepted は、決まった行と、軽い問題だけの答えがどれかの回にあった行（直近のその答えと、残った問題を unchecked に）。missing は、どの回にも重い問題の無い答えが無かった行。done は、全部の行が決まったとき。
//   違う回で決まった行どうしで、名指した元の行（arises_from）が accepted の中で合わなくなったら、名指しを 0 にし、その訳を unchecked に足す。
// rejection は、差し戻した訳の全部（前の回の分を含む）である。変更の仕組みの番号に当たらない答えも、訳にする。
// 結果の全部（done、round、clean、soft、accepted、missing、rejection）は、実行の入力につれて育つので、ARTIFACTS_DIR/restate/round-<回>.json に書き、パス（path）を返す（訳は run-file.ts）。
// 出力に残すのは、繰り返しを止めるかを決める done、round、言い直す AI のプロンプトに入れる rejection と fields と、path である。前の回の結果（INPUTS_PREV）も、その path から読む。
// fields は、決まった行（clean）の分野の文を、重ねずに行の番号の順に並べた物である。後の回で言い直す行の分野を、決まった行と同じ文にさせるために渡す。
//   足した訳: 回をまたいで決まった行の分野の文が、同じ分野でも言い回しが違い、分野ごとの地図が 7 行で 5 枚になった（issue #193 の実行 4d702e26。3 枚は同じ分野の言い替え）。
import { identifiers, type MeansWord, meansIn, namesIn } from "./names";
import { readRunFile, writeRunFile } from "./run-file";

type Restated = { n: number; problem: string; activity: string; field: string; proposed: string; arises_from: number; queries: string[]; deps: string[] };
type Problem = { msg: string; soft: boolean };
type Names = { lines: { n: number; where: string; text: string }[]; own_names: string[]; means_words: MeansWord[] };
type Dep = { name: string; version: string; ecosystem: string };
const blank = (s: unknown) => typeof s !== "string" || s.trim() === "";
// fields: 1 行の答えの欄を見る。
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
// problems: 言い直した行の、機械で見つかる問題を、行の番号ごとに返す。
// 重い問題（soft: false）は行を差し戻し、どの回の答えにも残れば行を落とす: 対象の名前（検索語は外のサービスに出るので、対象の名前は出さない）、識別子の形の手段の語、欠けた欄、合わない番号、一覧に無い依存。軽い問題（soft: true）だけの答えは、決まらなくても、印を付けて比べに進める: 漢字かカタカナの手段の語（問題そのものの語であることが多い。移す元で、4 本の変更で落ちた 19 行のうち 13 行がこれで落ちた）。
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
// origins: 言い直した行が、問題の生まれる元に名指した行（arises_from）を確かめる。
// 名指せるのは、自分の手段を持つ別の行で、名指し返していない行だけである。名指しの無い行は 0 にする。
// misfit: 名指しが、rows の中の元の行の答えに合わない訳（合えば空）。同じ回の答えにも、回をまたいで決まった行にも使う。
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
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
const done = names.lines.every(({ n }) => clean[n]);
const path = writeRunFile("restate", `round-${round}.json`, { done, round, clean, soft, accepted, missing, rejection });
const settledFields = [...new Set(names.lines.flatMap(({ n }) => (clean[n] ? [clean[n].field] : [])))];
process.stdout.write(JSON.stringify({ done, round, rejection, fields: settledFields, path }));
