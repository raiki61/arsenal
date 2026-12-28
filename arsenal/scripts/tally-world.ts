// 組ごとの判定（INPUTS_COMPARED）を、組んだ世の中のやり方（INPUTS_PAIRED）に当てて確かめ、結果をまとめる。黙って落とす物を作らない。
// INPUTS_PAIRED、INPUTS_RESTATED、INPUTS_VIEWS、INPUTS_MAPS は、ファイルのパスで受け取る。結果の全部もファイルに書き、出力は、そのパス（path）と、違いを束ねる AI のプロンプトに入れる differs だけにする（訳は run-file.ts）。
// 結果の欄のうち、名前から読めない物:
//   purpose_read（目的の文書が渡されたか）、differs の arises_from（その問題が生まれる元の仕組みの番号。無ければ 0。分野の地図から来た違いには付かない）、elsewhere（世の中のやり方が、変更の仕組みとは別の仕事のやり方を書くとして比べなかった組）、
//   missing（言い直しで落ちた行と、探す役が答えなかった種類の行）、invalid（確かめに合わない組と訳）、unchecked（軽い問題が残ったまま比べた言い直しの行）、
//   fields（分野ごとの地図の並び。形は cut-views の頭のコメント）、maps（分野ごとの地図を中身ごとまとめた束のパス。次の実行に渡すと、同じ分野の地図を作り直さない）、unmapped（地図を作る実行が失敗した分野と訳）。
// differs の後ろに、分野の地図から来た違いを足すのは、違いを束ねる段が、比べの違いと同じく変更の方針に照らして束ねるため（issue #193）。
// 確かめに合わない答えを直して合わせることはしない（AI の答えの欠けを、コードで吸わない）。
import { readRunFile, writeRunFile } from "./run-file";
import type { Unmapped } from "./split-maps";

type Row = { id: string; kind: string; name: string; version: string; layer: string; practice: string; found: boolean; basis: string; sources: { url: string }[] };
type Member = { n: number; proposed: string; level: string; arises_from: number };
type Paired = { id: string; problem: string; members: Member[]; rows: Row[]; missing: string };
type Item = { class: string; row: string; n: number; verdict: "same" | "differs" | "not_arising" | "none" | "elsewhere"; challenge: string; why: string };
const isDifference = ({ verdict }: Item) => verdict === "differs" || verdict === "not_arising";
function problem(got: Item[], member: Member, row: Row): string {
  const it = got[0];
  if (!it) return "no entry";
  if (got.length > 1) return "more than one entry";
  // origin の行（別の仕組みの手段から生まれる問題として、その行の種類で比べる行）は、相手がその問題に触れないことがあるので、none も許す。
  const noneDue = member.proposed.trim() === "" || !row.found;
  const noneOk = noneDue || member.level === "origin";
  if (noneDue && it.verdict !== "none") return `verdict ${it.verdict} does not fit (none when the line has no means or the row found nothing)`;
  if (!noneOk && it.verdict === "none") return "verdict none does not fit (the line has means and the row found something)";
  if (it.verdict === "elsewhere" && it.why.trim() === "") return "elsewhere without the job each side takes on";
  if (it.verdict === "not_arising" && member.level !== "origin") return "verdict not_arising does not fit (only for a line compared in the class of the line its problem arises from)";
  return isDifference(it) && it.challenge.trim().length < 20 ? `${it.verdict} without a challenge of 20 characters` : "";
}
function verdicts(paired: Paired[], items: Item[]) {
  const valid: (Item & { level: string; arises_from: number; means: boolean; found: Row })[] = [];
  const invalid: { class: string; row: string; n: number; why: string }[] = [];
  for (const c of paired.filter((c) => c.missing === "")) {
    for (const row of c.rows) {
      for (const m of c.members) {
        const got = items.filter((it) => it.class === c.id && it.row === row.id && it.n === m.n);
        const why = problem(got, m, row);
        if (why) invalid.push({ class: c.id, row: row.id, n: m.n, why });
        else valid.push({ ...(got[0] as Item), level: m.level, arises_from: m.arises_from, means: m.proposed.trim() !== "", found: row });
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
const compared = valid
  .filter(isDifference)
  .map((v) => ({ ...differ(v), verdict: v.verdict, arises_from: v.arises_from, practice: v.found.practice, basis: v.found.basis, sources: v.found.sources.map((s) => s.url) }));
const views = readRunFile<{ fields: object[]; differs: object[]; notes: string[] }>(process.env.INPUTS_VIEWS || fail("INPUTS_VIEWS is not set."));
const differs = [...compared, ...views.differs].map((d, i) => ({ id: `d${i + 1}`, ...d }));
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
const notes: string[] = [...read("INPUTS_DEPS").notes, ...pairNotes, ...views.notes];
type V = (typeof valid)[number];
const by = (verdict: string, of: (v: V) => string, keys: string[]) => Object.fromEntries(keys.map((k) => [k, valid.filter((v) => v.verdict === verdict && of(v) === k).length]));
const reason = (v: V) => (!v.means ? "no_means" : !v.found.found ? "not_found" : "untouched"); // untouched は、相手がその問題に触れないこと
const same = valid.filter((v) => v.verdict === "same").length;
const none = valid.filter((v) => v.verdict === "none").length;
const counts = { same, same_by: by("same", (v) => v.found.basis, ["web", "knowledge"]), none, none_by: by("none", reason, ["no_means", "not_found", "untouched"]) };
const maps = process.env.INPUTS_MAPS || fail("INPUTS_MAPS is not set.");
const unmapped: Unmapped[] = read("INPUTS_UNMAPPED");
const result = {
  purpose,
  purpose_read,
  differs,
  elsewhere,
  ...counts,
  missing: [...restated.missing, ...lost],
  invalid,
  unchecked,
  excerpts,
  notes,
  unmapped,
  fields: views.fields,
  maps,
};
// process.exit を呼ばない（訳は run-file.ts の頭）
process.stdout.write(JSON.stringify({ path: writeRunFile("tally", "tally.json", result), differs }));
