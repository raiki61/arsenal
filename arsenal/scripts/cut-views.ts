// 分野ごとの世界のモデル（地図のファイル。形は place-items の頭のコメント）と、こちらの断面との差（差のファイル。形は diff-models の頭のコメント）を、観点ごとに切って並べ（views）、差のうち、こちらが考える値打ちのある物を、比べた組の違いと同じ形の違い（differs）にする。
// 分野の並びは、控え（INPUTS_MAPS のパスのファイル。形は keep-map の頭のコメント）から読む。
// 観点は 2 つで、system は地図の行、phase は項目の時期で切る。モデルの項目は行と時期の両方を持つので、切るのに AI も web も要らない。
// 読み方は差のファイルの reading のまま使う（決め方は diff-models の頭のコメント）。違いにする物は、次の 3 つである。
//   欠けの候補: gap の全部。こちらの仕組みが無いので、n は 0、mechanism は空。
//   作り過ぎの候補: 製品が機能として出している所を、こちらが自前で作っている組。
//   世界の別のやり方: 地図に当たる項目の無いこちらの仕組みに対する、差の ours_only の alternative。
// install_a_tool と shown は違いにしない（道具を入れれば済む物は欠けではなく、見せるだけの物は判定しない。オーナーの判断、issue #168）。
// 返す物: path（中身は fields〔分野ごとの field、map、diff、views〕と differs と notes〔渡された地図のうち、使われなかった物の訳。渡された地図の分野の文は INPUTS_GIVEN〕）と、
//   maps（この実行の分野ごとの地図を、中身ごと 1 つにまとめた束。形は { maps: [{ field, model }] }。次の実行に渡して使い回す）。どちらもファイルのパスである（訳は run-file.ts）。
import { PHASES } from "./field-items";
import type { Kept } from "./keep-map";
import { readRunFile, writeRunFile } from "./run-file";

type Row = { id: string; name: string; outside?: boolean };
type WorldItem = { id: string; name: string; column?: string; condition: string; excerpts: { url: string }[] };
type Lacking = { world: string; name: string; row: string; phase?: string; column: string; reading: string };
type Placed = { ours: string; name: string; wheres: string[]; world: string; world_name: string; row: string; phase?: string };
type Alone = { name: string; wheres: string[]; alternative: { world: string; name: string } | null };
export type Model = { rows: Row[]; items: WorldItem[] };
export type Diff = { lacking: Lacking[]; placed: Placed[]; ours_only: Alone[]; maker: { ours: string; world: string; reading: string }[] };
type Line = { n: number; where: string; text: string };
const MAKER: Record<string, string> = {
  parts: "products give the pieces and leave putting them together to the user",
  own: "each company builds it for itself",
  unplaced: "only standards, research or criticism speak of it, and no source says who builds it",
};
const KIND: Record<string, string> = { own: "practice", unplaced: "standard" };
function fail(why: string): never {
  throw new Error(`cut-views: ${why}`);
}
function cut<T extends object>(rows: T[], at: (x: Lacking | Placed, row: T) => boolean, diff: Diff) {
  return rows.map((row) => {
    const lacking = diff.lacking.filter((l) => at(l, row));
    const names = (reading: string) => lacking.filter((l) => l.reading === reading).map((l) => l.name);
    const ours = [...new Set(diff.placed.filter((p) => at(p, row)).map((p) => p.world_name))];
    return { ...row, ours, gap: names("gap"), install: names("install_a_tool"), shown: names("shown").length };
  });
}
export function views(model: Model, diff: Diff) {
  const system = cut(
    model.rows.map((r) => ({ row: r.name, outside: r.outside === true })),
    (x, r) => x.row === r.row,
    diff,
  );
  const phase = cut(
    [...PHASES, "any"].map((phase) => ({ phase })),
    (x, r) => (x.phase ?? "any") === r.phase,
    diff,
  );
  return { system, phase };
}
// 分野の文は、字まで同じときだけ同じ分野とする。
export const unused = (given: string[], fields: string[]) =>
  given.filter((g) => !fields.includes(g)).map((g) => `the given map of the field "${g}" was not used: no field of this run has the same sentence`);
export function differs(field: string, model: Model, diff: Diff, lines: Line[]) {
  const world = new Map(model.items.map((i) => [i.id, i]));
  const line = (wheres: string[]) => lines.find((l) => wheres.includes(l.where));
  const one = (id: string, name: string, challenge: string, wheres: string[] = []) => {
    const w = world.get(id);
    const practice = w ? `${w.name}${w.condition ? ` (${w.condition})` : ""}` : name;
    const sources = [...new Set((w?.excerpts ?? []).map((x) => x.url))];
    const why = `From the map of the field "${field}", read by who builds the item in the world.`;
    const { n, text } = line(wheres) ?? { n: 0, text: "" };
    const against = { kind: KIND[w?.column ?? ""] ?? "product", name, version: "" };
    return { n, mechanism: text, level: "line", class: "", field, against, layer: "architecture", challenge, why, practice, basis: sources.length > 0 ? "web" : "knowledge", sources };
  };
  const gaps = diff.lacking
    .filter((l) => l.reading === "gap")
    .map((l) => one(l.world, l.name, `In the world ${MAKER[l.column] ?? l.column} (row "${l.row}", phase ${l.phase ?? "any"}): ${l.name}. The change has nothing for it.`));
  const over = diff.maker
    .filter((m) => m.reading === "builds_what_a_product_offers")
    .flatMap((m) => diff.placed.filter((p) => p.ours === m.ours && p.world === m.world))
    .map((p) => one(p.world, p.world_name, `The change builds ${p.name} for itself where products offer it as a feature (${p.world_name}).`, p.wheres));
  const instead = diff.ours_only.flatMap((o) =>
    o.alternative
      ? [one(o.alternative.world, o.alternative.name, `The change builds ${o.name}, which the map of the field has no item for; the world does it as ${o.alternative.name}.`, o.wheres)]
      : [],
  );
  return [...gaps, ...over, ...instead];
}

if (import.meta.main) {
  const kept = readRunFile<{ maps: Kept[] }>(process.env.INPUTS_MAPS || fail("INPUTS_MAPS is not set.")).maps;
  const lines: Line[] = (JSON.parse(process.env.INPUTS_NAMES || "null") ?? fail("INPUTS_NAMES is not set.")).lines;
  const read = kept.map((k) => ({ ...k, model: readRunFile<Model>(k.map), difference: readRunFile<Diff>(k.diff) }));
  const fields = read.map(({ field, map, diff, model, difference }) => ({ field, map, diff, views: views(model, difference) }));
  const all = read.flatMap(({ field, model, difference }) => differs(field, model, difference, lines));
  const given: string[] = JSON.parse(process.env.INPUTS_GIVEN || "[]");
  const notes = unused(
    given,
    kept.map((k) => k.field),
  );
  const maps = writeRunFile("cut-views", "maps.json", { maps: read.map(({ field, model }) => ({ field, model })) });
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify({ path: writeRunFile("cut-views", "views.json", { fields, differs: all, notes }), maps }));
}
