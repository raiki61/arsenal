// 言い直した行の、機械で見つかる問題を、行の番号ごとに返す関数。言い直しを差し戻すか決めるスクリプトが読み込む、共有の物である。Archon が script: で呼ぶ物ではない。
// 重い問題（soft: false）は行を差し戻し、最後の回でも残れば行を落とす: 対象の名前（検索語は外のサービスに出るので、対象の名前は出さない）、識別子の形の手段の語、欠けた欄、合わない番号、一覧に無い依存。軽い問題（soft: true）は、最後の回でも残れば、印を付けて比べに進める: 漢字かカタカナの手段の語（問題そのものの語であることが多い。移す元で、4 本の変更で落ちた 19 行のうち 13 行がこれで落ちた）と、変えたファイルが読み込む依存を選ばない訳の欠け。
import { identifiers, meansIn, namesIn } from "./names";
import { origins } from "./restate-origins";
export type Restated = { n: number; problem: string; activity: string; proposed: string; arises_from: number; queries: string[]; deps: string[]; deps_why: string };
export type Problem = { msg: string; soft: boolean };
export type Names = { lines: { n: number; where: string; text: string }[]; own_names: string[]; means_words: string[] };
export type Dep = { name: string; version: string; ecosystem: string; imported_by_touched: boolean };
export const blank = (s: unknown) => typeof s !== "string" || s.trim() === "";
export function problems(classes: Restated[], names: Names, deps: Dep[]) {
  const count = names.lines.length;
  const byN = new Map<number, Problem[]>();
  const add = (n: number, msg: string, soft = false) => byN.set(n, [...(byN.get(n) ?? []), { msg: `line ${n}: ${msg}`, soft }]);
  const third = new Set(deps.flatMap((d) => [d.name, d.version, ...identifiers(d.name)]).map((x) => x.toLowerCase())); // 依存の名前と版は、世の中の物の名前で、対象の名前でない
  const own = names.own_names.filter((name) => !third.has(name.toLowerCase()));
  const touched = deps.filter((d) => d.imported_by_touched).map((d) => d.name.toLowerCase());
  const rows = new Map<number, Restated>();
  for (const c of classes.filter((c) => Number.isInteger(c.n) && c.n >= 1 && c.n <= count)) {
    if (rows.has(c.n)) add(c.n, "a second entry for the same line");
    rows.set(c.n, rows.get(c.n) ?? c);
    if (c.queries.length < 1 || c.queries.length > 3) add(c.n, "queries must be 1 to 3 strings");
    for (const [key, text] of [["problem", c.problem], ["activity", c.activity], ...c.queries.map((q) => ["queries", q])] as [string, string][]) {
      if (blank(text)) add(c.n, `${key} is empty`);
      const found = namesIn(text, own);
      if (found.length) add(c.n, `${key} has names of the target ${JSON.stringify(found)}`);
      const words = meansIn(text, names.means_words);
      const kana = words.every((w) => !/[A-Za-z0-9]/.test(w));
      if (words.length) add(c.n, `${key} has words of the means ${JSON.stringify(words)}`, kana);
    }
    const stray = c.deps.filter((d) => !deps.some((dep) => dep.name.toLowerCase() === d.toLowerCase()));
    if (stray.length) add(c.n, `deps ${JSON.stringify(stray)} are not in the dependency list`);
    const unsaid = touched.length > 0 && !c.deps.some((d) => touched.includes(d.toLowerCase())) && blank(c.deps_why);
    if (unsaid) add(c.n, "no dependency imported by the changed files is picked, and deps_why does not say why", true);
  }
  for (const { n } of names.lines) if (!rows.has(n)) add(n, "no entry (give one entry for every request line)");
  origins(rows, count, add);
  return { byN, rows };
}
