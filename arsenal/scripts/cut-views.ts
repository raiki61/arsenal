// 分野ごとの世界のモデル（地図のファイル。形は place-items の頭のコメント）と、こちらの断面との差（差のファイル。形は diff-models の頭のコメント）を、観点ごとに切って並べ、
// 差のうち、こちらが考える値打ちのある物を、比べた組の違いと同じ形の違いにする。分野の並びは、控え（INPUTS_MAPS のパスのファイルの maps。形は keep-map の頭のコメント）から読む。
// 観点ごとの切り方（views）: system は地図の行（分野の上の領域、分野、下の領域）で、phase は項目の時期（開発中、リリース前、本番、改善、どれでも）で切る。モデルの項目は行と時期の両方を持つので、切るのに AI も web も要らない。
//   切った行ごとに、こちらの項目が置かれた世界の項目（ours）、本当の欠けの候補（gap）、道具を入れれば済む物（install）の名前と、見せるだけの物の数（shown）を並べる。
// 読み方は差のファイルの reading のまま使う（決め方は diff-models の頭のコメント。オーナーの判断、issue #168）: gap は、分野の行にあって、こちらに無い物のうち、使う側が組む物と、各社が自前で作る物と、誰が作るかを出どころが言わない物（研究や批判だけが言う物）。install_a_tool は、製品が機能として出していて、こちらに無い物。shown は、分野の外の行の物。
// 違いにする物（differs）は 3 つで、どれも分野の名前（field）を付ける:
//   欠けの候補（gap の全部。こちらの仕組みが無いので、n は 0、mechanism は空）、作り過ぎの候補（製品が機能として出している所を、こちらが自前で作っている組。差の maker の builds_what_a_product_offers）、
//   地図に当たる項目の無いこちらの仕組みに対する、世界の別のやり方（差の ours_only の alternative）。後の 2 つは、こちらの項目の根拠の一節の名（wheres）が、変更の仕組みの行（INPUTS_NAMES の lines）の where と同じ行の番号と文を付ける（無ければ 0 と空）。
//   install と shown は違いにしない（道具を入れれば済む物は欠けではなく、見せるだけの物は判定しない）。名前と数は views に、全部は差のファイルに残る。
// 世界の側の書き方（practice）は項目の名前と当てはまる条件、出どころ（sources）は地図の段の照合に残った抜き書きの URL である。
// 返す物: path（ARTIFACTS_DIR/cut-views/views.json。中身は fields〔分野ごとの field、map、diff、views〕と differs と notes〔渡された地図のうち、使われなかった物の訳。渡された地図の分野の文は INPUTS_GIVEN〕）と、
//   maps（ARTIFACTS_DIR/cut-views/maps.json。この実行の分野ごとの地図を、中身ごと 1 つにまとめた束で、形は { maps: [{ field, model }] }。次の実行に渡して使い回す物。読む側は known-fields）。どちらも、分野の数と地図の大きさにつれて育つので、ファイルで渡す（run-file.ts）。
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
// 違いの相手の種類。各社が自前で作る物は practice、誰が作るかを出どころが言わない物は standard、ほかは product。
const KIND: Record<string, string> = { own: "practice", unplaced: "standard" };
function fail(why: string): never {
  throw new Error(`cut-views: ${why}`);
}
// 1 つの切り方の行ごとに、置かれた物と、読み方ごとの無い物を並べる。at は、項目（置かれた物か、無い物）が、その切り方のどの行にあるか。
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
// 渡された地図のうち、この実行のどの分野とも文が違って使われなかった物の訳（分野の文は、字まで同じときだけ同じ分野とする）。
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
    // 照合に残った抜き書きが無ければ、根拠は knowledge。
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
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ path: writeRunFile("cut-views", "views.json", { fields, differs: all, notes }), maps }));
}
