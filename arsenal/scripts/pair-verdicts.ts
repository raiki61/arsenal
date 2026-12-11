// 比べる役の答えを、組んだ相手の行と依頼の行の組に当てて確かめる関数。Archon が script: で呼ぶ物ではない（共有の関数）。
// 組ごとに、ちょうど 1 つの答えがあるか、none が当てはまるか（依頼の行が手段を持たないか、行が何も見つけていないときは none だけ。別の行の手段から生まれる問題の行は none も許す）、differs に 20 字以上の問い直しがあるかを見る。
// 合う組は valid に、合わない組と、どの組にも当たらない答えは、訳と一緒に invalid に返す。答えを直して合わせることはしない（AI の答えの欠けを、コードで吸わない）。
export type Row = { id: string; kind: string; name: string; version: string; layer: string; practice: string; found: boolean; basis: string; sources: { url: string }[] };
export type Member = { n: number; proposed: string; level: string };
export type Paired = { id: string; members: Member[]; rows: Row[]; missing: string };
export type Item = { class: string; row: string; n: number; verdict: string; challenge: string; why: string };
function problem(got: Item[], member: Member, row: Row): string {
  const it = got[0];
  if (!it) return "no entry";
  if (got.length > 1) return "more than one entry";
  // 別の行の手段から生まれる問題として、その行の種類で比べる行（origin）は、相手がその問題に触れないことがあるので、none も許す（実物の 2 回で、確かめに通らなかった組がどれもこの形だった）。
  const noneDue = member.proposed.trim() === "" || !row.found;
  const noneOk = noneDue || member.level === "origin";
  if (noneDue && it.verdict !== "none") return `verdict ${it.verdict} does not fit (none when the line has no means or the row found nothing)`;
  if (!noneOk && it.verdict === "none") return "verdict none does not fit (the line has means and the row found something)";
  return it.verdict === "differs" && it.challenge.trim().length < 20 ? "differs without a challenge of 20 characters" : "";
}
export function verdicts(paired: Paired[], items: Item[]) {
  const valid: (Item & { level: string; means: boolean; found: Row })[] = [];
  const invalid: { class: string; row: string; n: number; why: string }[] = [];
  for (const c of paired.filter((c) => c.missing === "")) {
    for (const row of c.rows) {
      for (const m of c.members) {
        const got = items.filter((it) => it.class === c.id && it.row === row.id && it.n === m.n);
        const why = problem(got, m, row);
        if (why) invalid.push({ class: c.id, row: row.id, n: m.n, why });
        else valid.push({ ...(got[0] as Item), level: m.level, means: m.proposed.trim() !== "", found: row });
      }
    }
  }
  const pairs = new Set(paired.flatMap((c) => c.rows.flatMap((row) => c.members.map((m) => `${c.id}/${row.id}/${m.n}`))));
  for (const it of items.filter((it) => !pairs.has(`${it.class}/${it.row}/${it.n}`))) invalid.push({ class: it.class, row: it.row, n: it.n, why: "answers no pair" });
  return { valid, invalid };
}
