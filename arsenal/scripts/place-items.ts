// 分野の地図（1 つの観点で切った断面）を組む。地図を作る役が返した物（INPUTS_DRAWN の viewpoint、scope、rows、items）の抜き書きを、同じ URL から取り直して照合し、
// 抜き書きが 1 つも残らなかった項目と、無い行を指す項目を外し、両端の項目が残り、抜き書きが 1 つ以上残ったつながり（links）だけを残し、残った項目ごとに、残った抜き書きの出どころの種類（kind）から、誰が作っているかの区分（column）を決める。
// 頭に、分野の 1 文（INPUTS_FIELD）、観点の名前（INPUTS_VIEWPOINT）、組んだ日（made。UTC の日付）を付ける。役が使った観点の名前が渡した名前と違えば、組まずに失敗する。
// 残った抜き書きごとに、その URL が、検索で見つけた候補（INPUTS_CANDIDATES の candidates）にあるか（searched）を付け、候補の数と、検索で見つけた出どころの残った数を返す。
//   同じ URL かは、# より後と末尾の / を外し、host を小文字にして比べる。候補が 1 つも無いか、検索で見つけた出どころが 1 つも残らなければ、組まずに失敗する（地図がモデルの知っている物に閉じたと見る。オーナーの判断、issue #168）。
//   検索での発見を役の手順の文で頼まず、ここで数えて求める訳: モデルの知識は学んだ時期より古く、検索での発見はモデルを替えても要る（方式設計書の「設計の考え方」の 3）。
// 取り直しと照合は、抜き書きを取り直すスクリプト（recheck-excerpts）の関数をそのまま使う（照合のやり方を 2 つにしない）。項目を、そちらの言う種類（1 つの id と抜き書きの並び）として渡す。
// 区分の決め方（column）: 残った抜き書きに feature があれば product（世の中が汎用品で作っている）、無くて parts があれば parts（部品は買えるが、組み立ては各社）、
//   無くて practice があれば own（各社が自前で作っている）、どれも無ければ（standard と research だけ）unplaced（誰が作るかを出どころが言わない）。
//   汎用品の出どころが 1 つでもあれば、ほかに自前の事例があっても product にする。道具を入れれば済む所を、欠けと読まないため（オーナーの判断、issue #168）。
// 区分を AI に書かせず、ここで決める訳: 区分は、出どころの種類という、取り直しで残った物の値から決まる（方式設計書の「設計の考え方」の 3）。種類の付け違いは、ここでは止めない。
// 返す物（地図は実行の入力につれて育つので、ファイルにも書き、パスを返す。開発ルールの「値の渡し方は、型を付けた JSON とファイルの 2 通りにする」）:
//   path、field、viewpoint、made、scope、rows、items（残った項目。抜き書きは残った物だけで、searched 付き）、links（残ったつながり。同じ形の抜き書き付き）、dropped（外した項目とつながりと訳）、unchecked（上限を超えて照合しなかった抜き書きの数）、
//   sources（candidates: 候補の数、searched: 残った抜き書きのうち候補の URL の物の数、remembered: 候補に無い URL の物の数）、
//   grid（行ごとに、区分ごとの項目の id と名前の並び。行の順は rows のまま）。
import { pageText, recheck, type Status } from "./recheck-excerpts";
import { writeRunFile } from "./run-file";

type Kind = "feature" | "parts" | "practice" | "standard" | "research";
type Excerpt = { id: string; url: string; excerpt: string; kind: Kind; owner: string; published: string };
type Row = { id: string; name: string };
type Item = { id: string; row: string; name: string; phase: string; condition: string; excerpts: Excerpt[] };
type Link = { id: string; from: string; to: string; relation: string; excerpts: Excerpt[] };
// つながりの抜き書きは、項目と別の種類として取り直す。項目の id と重ならないように、頭に ~ を付ける。
export const linkGroup = (l: Link) => ({ id: `~${l.id}`, excerpts: l.excerpts });
export type Column = "product" | "parts" | "own" | "unplaced";
const COLUMNS: Column[] = ["product", "parts", "own", "unplaced"];
const BY_KIND: [Kind, Column][] = [
  ["feature", "product"],
  ["parts", "parts"],
  ["practice", "own"],
];
function fail(why: string): never {
  throw new Error(`place-items: ${why}`);
}
export function column(kinds: Kind[]): Column {
  return BY_KIND.find(([kind]) => kinds.includes(kind))?.[1] ?? "unplaced";
}
const unique = (what: string, ids: string[]) => {
  if (new Set(ids).size < ids.length) fail(`two ${what} have the same id.`);
};
export const urlKey = (url: string) => {
  const u = url.trim().replace(/#.*$/, "").replace(/\/$/, "");
  return u.replace(/^(https?:\/\/)([^/]+)/i, (_, scheme: string, host: string) => scheme.toLowerCase() + host.toLowerCase());
};
export function place(rows: Row[], items: Item[], links: Link[], status: Record<string, Status>, candidates: string[]) {
  unique(
    "rows",
    rows.map((r) => r.id),
  );
  unique(
    "items",
    items.map((i) => i.id),
  );
  const of = (item: Item, x: Excerpt) => status[`${item.id}/${x.id}`] ?? fail(`no recheck status for ${item.id}/${x.id}.`);
  const known = new Set(rows.map((r) => r.id));
  const found = new Set(candidates.map(urlKey));
  const kept: (Omit<Item, "excerpts"> & { column: Column; excerpts: (Excerpt & { searched: boolean })[] })[] = [];
  const dropped: { id: string; name: string; reasons: { excerpt: string; state: string; why: string }[] }[] = [];
  let unchecked = 0;
  for (const item of items) {
    unchecked += item.excerpts.filter((x) => of(item, x).state === "unchecked").length;
    const left = item.excerpts.filter((x) => of(item, x).state === "kept");
    if (!known.has(item.row)) dropped.push({ id: item.id, name: item.name, reasons: [{ excerpt: "", state: "dropped", why: `names no row (${item.row})` }] });
    else if (left.length > 0) kept.push({ ...item, excerpts: left.map((x) => ({ ...x, searched: found.has(urlKey(x.url)) })), column: column(left.map((x) => x.kind)) });
    else dropped.push({ id: item.id, name: item.name, reasons: item.excerpts.map((x) => ({ excerpt: x.id, ...of(item, x) })) });
  }
  const cell = (row: string, c: Column) => kept.filter((i) => i.row === row && i.column === c).map(({ id, name }) => ({ id, name }));
  const grid = rows.map((r) => ({ row: r.id, name: r.name, cells: Object.fromEntries(COLUMNS.map((c) => [c, cell(r.id, c)])) }));
  const ends = new Set(kept.map((i) => i.id));
  const keptLinks = [];
  for (const l of links) {
    const left = l.excerpts.filter((x) => (status[`~${l.id}/${x.id}`] ?? fail(`no recheck status for link ${l.id}/${x.id}.`)).state === "kept");
    const name = `${l.from} ${l.relation} ${l.to}`;
    if (!ends.has(l.from) || !ends.has(l.to)) dropped.push({ id: l.id, name, reasons: [{ excerpt: "", state: "dropped", why: "an end is not a kept item" }] });
    else if (left.length === 0) dropped.push({ id: l.id, name, reasons: [{ excerpt: "", state: "dropped", why: "no excerpt of the link was found again" }] });
    else keptLinks.push({ ...l, excerpts: left.map((x) => ({ ...x, searched: found.has(urlKey(x.url)) })) });
  }
  const excerpts = kept.flatMap((i) => i.excerpts);
  const searched = excerpts.filter((x) => x.searched).length;
  if (found.size === 0) fail("the search found no candidate source.");
  if (searched === 0) fail("no source found by search is left in the map; it rests only on pages the model already knew.");
  return { rows, items: kept, links: keptLinks, dropped, unchecked, grid, sources: { candidates: found.size, searched, remembered: excerpts.length - searched } };
}

if (import.meta.main) {
  const drawn: { viewpoint: string; scope: string; rows: Row[]; items: Item[]; links: Link[] } = JSON.parse(process.env.INPUTS_DRAWN || "null") ?? fail("INPUTS_DRAWN is not set.");
  const given = (name: string) => (process.env[name] ?? "").trim() || fail(`${name} is not set or empty.`);
  const field = given("INPUTS_FIELD");
  const viewpoint = given("INPUTS_VIEWPOINT");
  if (drawn.viewpoint !== viewpoint) fail(`the map was drawn by viewpoint "${drawn.viewpoint}", not "${viewpoint}" (empty when no viewpoint has that name).`);
  const found: { candidates: { url: string }[] } = JSON.parse(process.env.INPUTS_CANDIDATES || "null") ?? fail("INPUTS_CANDIDATES is not set.");
  const status = await recheck([...drawn.items, ...drawn.links.map(linkGroup)], pageText);
  const map = {
    field,
    viewpoint,
    made: new Date().toISOString().slice(0, 10),
    scope: drawn.scope,
    ...place(
      drawn.rows,
      drawn.items,
      drawn.links,
      status,
      found.candidates.map((c) => c.url),
    ),
  };
  const path = writeRunFile("place-items", "map.json", map);
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ path, ...map }));
}
