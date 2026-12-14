// 組ごとの判定（INPUTS_COMPARED）を、組んだ世の中のやり方（INPUTS_PAIRED）に当てて確かめ（下の verdicts）、結果をまとめる。黙って落とす物を作らない。比べた組が 1 つも無ければ失敗させる。
// 返す物: purpose と purpose_read（INPUTS_NAMES の目的と、目的の文書が渡されたか。INPUTS_PURPOSE の目的の文書のパスで決める）、differs（違う組の全部。d1 からの番号、どの仕組みか、相手、層、世の中の解き方、選ばない訳の問い、出どころ）、
//   elsewhere（世の中のやり方が、変更の仕組みとは別の仕事のやり方を書くとして比べなかった組。differs と同じ欄から、選ばない訳の問いと、世の中の解き方と出どころを除いた物）、same と none の数、same_by（same の、出どころで確かめた web と、知識だけの knowledge の数）、none_by（none の訳ごとの数）、missing（言い直しで落ちた行と、探す役が答えなかった種類の行）、invalid（確かめに合わない組と訳）、
//   unchecked（軽い問題が残ったまま比べた言い直しの行）、excerpts（抜き書きの状態ごとの数と、残らなかった抜き書きの訳）、notes（依存の一覧と、組んだ結果の訳を 1 つの並びにした物）、
//   fields（分野ごとの、地図のファイルと差のファイルのパス。INPUTS_MAPS のパスのファイルの控えから読む。差の形は diff-models の頭のコメント）。地図を作れなかった分野は、種類ごとに notes に訳を足す。
// differs の後ろには、分野の地図から来た違いを足す（mapped）: 地図の上で変更の仕組みと同じ行にあって変更に無い世界の項目（nearby）と、地図に当たる項目の無い仕組みに対する世界の別のやり方（alone の alternative）。
//   同じ分野の同じ世界の項目は、種類をまたいで 1 つにする（最初の種類の物）。地図の結果を読む所を違いの 1 か所にし、違いを束ねる段が、比べの違いと同じく変更の方針に照らして束ねるため（issue #193）。
// 受け取る物は、ほかに、変更の仕組み（INPUTS_NAMES）、言い直しの結果（INPUTS_RESTATED）、抜き書きの照合（INPUTS_CHECKED）、依存の一覧（INPUTS_DEPS の notes）。INPUTS_PAIRED は、組んだ結果の classes と notes。
// INPUTS_PAIRED と INPUTS_RESTATED は、それを書いたスクリプトが返したファイルのパスである。下の返す物の全部は、実行の入力につれて育つので、ARTIFACTS_DIR/tally/tally.json に書き、
//   パス（path）と、違いを束ねる AI のプロンプトに入れる differs だけを出力にする（訳は run-file.ts）。
// verdicts: 判定を、組んだ世の中のやり方と変更の仕組みの組に当てて確かめる関数。
// 組ごとに、ちょうど 1 つの答えがあるか、none が当てはまるか（変更の仕組みが手段を持たないか、行が何も見つけていないときは none だけ。別の行の手段から生まれる問題の行は none も許す）、differs に 20 字以上の選ばない訳の問いがあるかを見る。
// elsewhere は、none だけが当てはまる組（上の括弧の前半）のほかで許す。
// 合う組は valid に、合わない組と、どの組にも当たらない答えは、訳と一緒に invalid に返す。答えを直して合わせることはしない（AI の答えの欠けを、コードで吸わない）。
import { readRunFile, writeRunFile } from "./run-file";

type Row = { id: string; kind: string; name: string; version: string; layer: string; practice: string; found: boolean; basis: string; sources: { url: string }[] };
type Member = { n: number; proposed: string; level: string };
type World = { world: string; name: string; kind: string; practice: string; sources: string[] };
type Placement = { field: string; nearby: (World & { row: string; column: string })[]; alone: { n: number; name: string; alternative: World | null }[] } | { field: string; failed: string };
type Paired = { id: string; problem: string; members: Member[]; rows: Row[]; missing: string; map: Placement };
type Item = { class: string; row: string; n: number; verdict: "same" | "differs" | "none" | "elsewhere"; challenge: string; why: string };
function problem(got: Item[], member: Member, row: Row): string {
  const it = got[0];
  if (!it) return "no entry";
  if (got.length > 1) return "more than one entry";
  // 別の行の手段から生まれる問題として、その行の種類で比べる行（origin）は、相手がその問題に触れないことがあるので、none も許す（実物の 2 回で、確かめに通らなかった組がどれもこの形だった）。
  const noneDue = member.proposed.trim() === "" || !row.found;
  const noneOk = noneDue || member.level === "origin";
  if (noneDue && it.verdict !== "none") return `verdict ${it.verdict} does not fit (none when the line has no means or the row found nothing)`;
  if (!noneOk && it.verdict === "none") return "verdict none does not fit (the line has means and the row found something)";
  if (it.verdict === "elsewhere" && it.why.trim() === "") return "elsewhere without the part the row takes on";
  return it.verdict === "differs" && it.challenge.trim().length < 20 ? "differs without a challenge of 20 characters" : "";
}
function verdicts(paired: Paired[], items: Item[]) {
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

const read = (name: string) => JSON.parse(process.env[name] || "null") ?? fail(`${name} is not set.`);
function fail(why: string): never {
  throw new Error(`tally-world: ${why}`);
}
const { classes: paired, notes: pairNotes }: { classes: Paired[]; notes: string[] } = readRunFile(process.env.INPUTS_PAIRED || fail("INPUTS_PAIRED is not set."));
const items: Item[] = read("INPUTS_COMPARED").items;
const { lines, purpose }: { lines: { n: number; text: string }[]; purpose: string } = read("INPUTS_NAMES");
const purpose_read = (process.env.INPUTS_PURPOSE ?? "") !== "";
const restated: { missing: { n: number; why: string }[]; accepted: { n: number; unchecked: string[] }[] } = readRunFile(process.env.INPUTS_RESTATED || fail("INPUTS_RESTATED is not set."));
const checked: { status: Record<string, { state: "kept" | "dropped" | "unchecked"; why: string }> } = read("INPUTS_CHECKED");
const { valid, invalid } = verdicts(paired, items);
const listed = invalid.map((i) => `${i.class}/${i.row}/line ${i.n}: ${i.why}`).join(" / ");
if (valid.length === 0) fail(`no pair of a request line and a counterpart was compared: ${listed || "no class reached the comparer"}`);
const mechanism = (n: number) => lines.find((l) => l.n === n)?.text ?? "";
const against = ({ kind, name, version }: Row) => ({ kind, name, version });
const differ = ({ n, level, class: id, found: r, challenge, why }: (typeof valid)[number]) => ({ n, mechanism: mechanism(n), level, class: id, against: against(r), layer: r.layer, challenge, why });
const compared = valid.filter((v) => v.verdict === "differs").map((v) => ({ ...differ(v), practice: v.found.practice, basis: v.found.basis, sources: v.found.sources.map((s) => s.url) }));
const seen = new Set<string>();
const mapped = paired.flatMap((c) => {
  if ("failed" in c.map) return [];
  const { field, nearby, alone } = c.map;
  const why = `The map of the field "${field}" places this world item next to the change's mechanisms.`;
  const one = (n: number, w: World, challenge: string) => {
    if (seen.has(`${field}/${w.world}`)) return [];
    seen.add(`${field}/${w.world}`);
    const against = { kind: w.kind, name: w.name, version: "" };
    return [{ n, mechanism: mechanism(n), level: "line", class: c.id, against, layer: "architecture", challenge, why, practice: w.practice, basis: "web", sources: w.sources }];
  };
  const instead = alone.flatMap((a) => (a.alternative ? one(a.n, a.alternative, `The change builds ${a.name} where the field map has no item; the world does it as ${a.alternative.name}.`) : []));
  const beside = nearby.flatMap((l) =>
    one(c.members[0]?.n ?? 0, l, `The field map puts ${l.name} (${l.column}) in the row "${l.row}" beside what the change builds, and the change has nothing for it.`),
  );
  return [...instead, ...beside];
});
const differs = [...compared, ...mapped].map((d, i) => ({ id: `d${i + 1}`, ...d }));
const elsewhere = valid
  .filter((v) => v.verdict === "elsewhere")
  .map((v) => {
    const { challenge, ...rest } = differ(v);
    return rest;
  });
const lost = paired.filter((c) => c.missing !== "").flatMap((c) => c.members.filter((m) => m.level === "line").map((m) => ({ n: m.n, why: `class ${c.id}: ${c.missing}` })));
const states = Object.entries(checked.status);
const tally = (state: string) => states.filter(([, s]) => s.state === state).length;
const reasons = states.filter(([, s]) => s.state !== "kept").map(([excerpt, { state, why }]) => ({ excerpt, state, why }));
const excerpts = { kept: tally("kept"), dropped: tally("dropped"), unchecked: tally("unchecked"), reasons };
const unchecked = restated.accepted.filter((a) => a.unchecked.length > 0).map(({ n, unchecked }) => ({ n, problems: unchecked }));
const notes: string[] = [...read("INPUTS_DEPS").notes, ...pairNotes];
type V = (typeof valid)[number];
const by = (verdict: string, of: (v: V) => string, keys: string[]) => Object.fromEntries(keys.map((k) => [k, valid.filter((v) => v.verdict === verdict && of(v) === k).length]));
const reason = (v: V) => (!v.means ? "no_means" : !v.found.found ? "not_found" : "untouched"); // 比べる物が無い訳: 手段が無い、相手が見つからない、相手がその問題に触れない
const same = valid.filter((v) => v.verdict === "same").length;
const none = valid.filter((v) => v.verdict === "none").length;
const counts = { same, same_by: by("same", (v) => v.found.basis, ["web", "knowledge"]), none, none_by: by("none", reason, ["no_means", "not_found", "untouched"]) };
const fields = readRunFile<{ maps: { field: string; map: string; diff: string }[] }>(process.env.INPUTS_MAPS || fail("INPUTS_MAPS is not set.")).maps.map(({ field, map, diff }) => ({
  field,
  map,
  diff,
}));
const failed = paired.flatMap((c) => ("failed" in c.map ? [`${c.id}: no map for the field "${c.map.field}": ${c.map.failed}`] : []));
const result = { purpose, purpose_read, differs, elsewhere, ...counts, missing: [...restated.missing, ...lost], invalid, unchecked, excerpts, notes: [...notes, ...failed], fields };
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ path: writeRunFile("tally", "tally.json", result), differs }));
