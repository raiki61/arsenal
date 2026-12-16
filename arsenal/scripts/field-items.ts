// 分野の地図の項目を扱う、スクリプトが読み込む共有の物。Archon が script: で呼ぶ物ではない（置き場は、方式設計書の「置き場と依存の向き」）。
// 地図の項目を作り直すどのスクリプトも、同じ区分の決め方と同じ形で項目を扱うために置く（決め方を 2 つにしない）。
// 区分の決め方（column）: 残った抜き書きに feature があれば product（世の中が汎用品で作っている）、無くて parts があれば parts（部材は買えるが、組み立ては各社）、
//   無くて practice があれば own（各社が自前で作っている）、どれも無ければ（standard と research だけ）unplaced（誰が作るかを出どころが言わない）。
//   汎用品の出どころが 1 つでもあれば、ほかに自前の事例があっても product にする。道具を入れれば済む所を、欠けと読まないため（オーナーの判断、issue #168）。
// 区分を AI に書かせず、ここで決める訳: 区分は、出どころの種類という、取り直しで残った物の値から決まる（方式設計書の「設計の考え方」の 3）。種類の付け違いは、ここでは止めない。
import type { Status } from "./recheck-excerpts";

export type Kind = "feature" | "parts" | "practice" | "standard" | "research";
export type Excerpt = { id: string; url: string; excerpt: string; kind: Kind; owner: string; published: string };
export type Row = { id: string; name: string };
export type Item = { id: string; row: string; name: string; phase: string; condition: string; excerpts: Excerpt[] };
export type Link = { id: string; from: string; to: string; relation: string; excerpts: Excerpt[] };
// つながりの抜き書きは、項目と別の種類として取り直す。項目の id と重ならないように、頭に ~ を付ける。
export const linkGroup = (l: Link) => ({ id: `~${l.id}`, excerpts: l.excerpts });
// 項目の時期（phase）のうち、決まった時期を言う物（どの時期でもの any は入れない）。
export const PHASES = ["development", "pre_release", "production", "improvement"];
export type Column = "product" | "parts" | "own" | "unplaced";
const COLUMNS: Column[] = ["product", "parts", "own", "unplaced"];
const BY_KIND: [Kind, Column][] = [
  ["feature", "product"],
  ["parts", "parts"],
  ["practice", "own"],
];
function fail(why: string): never {
  throw new Error(`field-items: ${why}`);
}
export function column(kinds: Kind[]): Column {
  return BY_KIND.find(([kind]) => kinds.includes(kind))?.[1] ?? "unplaced";
}
export const unique = (what: string, ids: string[]) => {
  if (new Set(ids).size < ids.length) fail(`two ${what} have the same id.`);
};
export const urlKey = (url: string) => {
  const u = url.trim().replace(/#.*$/, "").replace(/\/$/, "");
  return u.replace(/^(https?:\/\/)([^/]+)/i, (_, scheme: string, host: string) => scheme.toLowerCase() + host.toLowerCase());
};
export type Kept = Omit<Item, "excerpts"> & { column: Column; excerpts: (Excerpt & { searched: boolean })[] };
export type Dropped = { id: string; name: string; reasons: { excerpt: string; state: string; why: string }[] };
// 項目ごとに、照合で残った抜き書きだけを残し、区分と searched を付ける。残らない項目と、無い行を指す項目は、訳を付けて外す。
export function keep(rows: Row[], items: Item[], status: Record<string, Status>, candidates: string[]) {
  unique(
    "items",
    items.map((i) => i.id),
  );
  const of = (item: Item, x: Excerpt) => status[`${item.id}/${x.id}`] ?? fail(`no recheck status for ${item.id}/${x.id}.`);
  const known = new Set(rows.map((r) => r.id));
  const found = new Set(candidates.map(urlKey));
  const kept: Kept[] = [];
  const dropped: Dropped[] = [];
  let unchecked = 0;
  for (const item of items) {
    unchecked += item.excerpts.filter((x) => of(item, x).state === "unchecked").length;
    const left = item.excerpts.filter((x) => of(item, x).state === "kept");
    if (!known.has(item.row)) dropped.push({ id: item.id, name: item.name, reasons: [{ excerpt: "", state: "dropped", why: `names no row (${item.row})` }] });
    else if (left.length > 0) kept.push({ ...item, excerpts: left.map((x) => ({ ...x, searched: found.has(urlKey(x.url)) })), column: column(left.map((x) => x.kind)) });
    else dropped.push({ id: item.id, name: item.name, reasons: item.excerpts.map((x) => ({ excerpt: x.id, ...of(item, x) })) });
  }
  return { kept, dropped, unchecked };
}
// 行ごとに、区分ごとの項目の id と名前の並び。行の順は rows のまま。
export const gridOf = (rows: Row[], items: Kept[]) =>
  rows.map((r) => ({
    row: r.id,
    name: r.name,
    cells: Object.fromEntries(COLUMNS.map((c) => [c, items.filter((i) => i.row === r.id && i.column === c).map(({ id, name }) => ({ id, name }))])),
  }));
// 残った抜き書きのうち、検索で見つけた候補の URL の物と、そうでない物の数。
export const countSources = (candidates: number, items: Kept[]) => {
  const excerpts = items.flatMap((i) => i.excerpts);
  const searched = excerpts.filter((x) => x.searched).length;
  return { candidates, searched, remembered: excerpts.length - searched };
};
// 両端の項目が残っていないつながりを外し、訳を付けて返す。項目を外すスクリプトは、外した後に必ず通す（つながりの端が消えた項目を指さないため）。
export function pruneLinks<L extends { id: string; from: string; to: string; relation: string }>(links: L[], items: { id: string }[]) {
  const ends = new Set(items.map((i) => i.id));
  const kept = links.filter((l) => ends.has(l.from) && ends.has(l.to));
  const dropped = links
    .filter((l) => !(ends.has(l.from) && ends.has(l.to)))
    .map((l) => ({ id: l.id, name: `${l.from} ${l.relation} ${l.to}`, reasons: [{ excerpt: "", state: "dropped", why: "an end is not a kept item" }] }));
  return { links: kept, dropped };
}
