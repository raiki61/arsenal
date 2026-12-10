// 比べる役の答えを、組んだ相手の行と依頼の行の組に当てて確かめる関数。比べた結果をまとめるスクリプトが読み込む、共有の物である。Archon が script: で呼ぶ物ではない。
// 組ごとに、ちょうど 1 つの答えがあるか、none が当てはまるときだけ none か（依頼の行が手段を持たないか、行が何も見つけていない）、differs に 20 字以上の問い直しがあるかを見る。
// 合う組は valid に、合わない組は訳と一緒に invalid に返す。答えを直して合わせることはしない（AI の答えの欠けを、コードで吸わない）。
export type Row = { id: string; kind: string; name: string; version: string; layer: string; practice: string; found: boolean; basis: string; sources: { url: string }[] };
export type Member = { n: number; proposed: string; level: string };
export type Paired = { id: string; members: Member[]; rows: Row[]; missing: string };
export type Item = { class: string; row: string; n: number; verdict: string; challenge: string; why: string };
function problem(got: Item[], member: Member, row: Row): string {
  const it = got[0];
  if (!it) return "no entry";
  if (got.length > 1) return "more than one entry";
  const noneDue = member.proposed.trim() === "" || !row.found;
  if (noneDue !== (it.verdict === "none")) return `verdict ${it.verdict} does not fit (none only when the line has no means or the row found nothing)`;
  return it.verdict === "differs" && it.challenge.trim().length < 20 ? "differs without a challenge of 20 characters" : "";
}
export function verdicts(paired: Paired[], items: Item[]) {
  const valid: (Item & { level: string; found: Row })[] = [];
  const invalid: { class: string; row: string; n: number; why: string }[] = [];
  for (const c of paired.filter((c) => c.missing === "")) {
    for (const row of c.rows) {
      for (const m of c.members) {
        const got = items.filter((it) => it.class === c.id && it.row === row.id && it.n === m.n);
        const why = problem(got, m, row);
        if (why) invalid.push({ class: c.id, row: row.id, n: m.n, why });
        else valid.push({ ...(got[0] as Item), level: m.level, found: row });
      }
    }
  }
  return { valid, invalid };
}
