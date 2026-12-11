// 比べる役の答え（INPUTS_COMPARED）を、組んだ相手の行（INPUTS_PAIRED）に当てて確かめ（pair-verdicts.ts）、結果をまとめる。黙って落とす物を作らない。比べた組が 1 つも無ければ失敗させる。
// 返す物: purpose と purpose_read（仕組みを書き出す役が書いた目的と、目的の文書が渡されたか。INPUTS_PURPOSE の目的の文書のパスで決める）、differs（違う組の全部。どの仕組みか、相手、層、世の中の解き方、問い直し、出どころ）、same と none の数、same_by（same の、出どころで確かめた web と、知識だけの knowledge の数）、none_by（none の訳ごとの数）、missing（言い直しで落ちた行と、探す役が答えなかった種類の行）、invalid（確かめに合わない組と訳）、
//   unchecked（軽い問題が残ったまま比べた言い直しの行）、excerpts（抜き書きの状態ごとの数と、取り直しが網に届いたか）、notes（ほかのスクリプトの書いた訳。渡す側が、スクリプトごとの並びを並べて渡す）。
// 受け取る物は、ほかに、依頼の行（INPUTS_NAMES）、言い直しの結果（INPUTS_RESTATED）、抜き書きの照合（INPUTS_CHECKED）。
import { type Item, type Paired, type Row, verdicts } from "./pair-verdicts";

const read = (name: string) => JSON.parse(process.env[name] || "null") ?? fail(`${name} is not set.`);
function fail(why: string): never {
  throw new Error(`tally-world: ${why}`);
}
const paired: Paired[] = read("INPUTS_PAIRED");
const items: Item[] = read("INPUTS_COMPARED").items;
const { lines, purpose }: { lines: { n: number; text: string }[]; purpose: string } = read("INPUTS_NAMES");
const purpose_read = (process.env.INPUTS_PURPOSE ?? "") !== "";
const restated: { missing: { n: number; why: string }[]; accepted: { n: number; unchecked: string[] }[] } = read("INPUTS_RESTATED");
const checked: { status: Record<string, { state: string }>; offline: boolean } = read("INPUTS_CHECKED");
const { valid, invalid } = verdicts(paired, items);
const listed = invalid.map((i) => `${i.class}/${i.row}/line ${i.n}: ${i.why}`).join(" / ");
if (valid.length === 0) fail(`no pair of a request line and a counterpart was compared: ${listed || "no class reached the comparer"}`);
const mechanism = (n: number) => lines.find((l) => l.n === n)?.text ?? "";
const against = ({ kind, name, version }: Row) => ({ kind, name, version });
const differ = ({ n, level, class: id, found: r, challenge, why }: (typeof valid)[number]) => ({ n, mechanism: mechanism(n), level, class: id, against: against(r), layer: r.layer, challenge, why });
const differs = valid.filter((v) => v.verdict === "differs").map((v) => ({ ...differ(v), practice: v.found.practice, basis: v.found.basis, sources: v.found.sources.map((s) => s.url) }));
const lost = paired.filter((c) => c.missing !== "").flatMap((c) => c.members.filter((m) => m.level === "line").map((m) => ({ n: m.n, why: `class ${c.id}: ${c.missing}` })));
const states = Object.values(checked.status).map((s) => s.state);
const tally = (state: string) => states.filter((s) => s === state).length;
const excerpts = { kept: tally("kept"), dropped: tally("dropped"), unchecked: tally("unchecked"), offline: checked.offline };
const unchecked = restated.accepted.filter((a) => a.unchecked.length > 0).map(({ n, unchecked }) => ({ n, problems: unchecked }));
const notes = (read("INPUTS_NOTES") as string[][]).flat();
type V = (typeof valid)[number];
const by = (verdict: string, of: (v: V) => string, keys: string[]) => Object.fromEntries(keys.map((k) => [k, valid.filter((v) => v.verdict === verdict && of(v) === k).length]));
const reason = (v: V) => (!v.means ? "no_means" : !v.found.found ? "not_found" : "untouched"); // 比べる物が無い訳: 手段が無い、相手が見つからない、相手がその問題に触れない
const same = valid.filter((v) => v.verdict === "same").length;
const none = valid.filter((v) => v.verdict === "none").length;
const counts = { same, same_by: by("same", (v) => v.found.basis, ["web", "knowledge"]), none, none_by: by("none", reason, ["no_means", "not_found", "untouched"]) };
const result = { purpose, purpose_read, differs, ...counts, missing: [...restated.missing, ...lost], invalid, unchecked, excerpts, notes };
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify(result));
