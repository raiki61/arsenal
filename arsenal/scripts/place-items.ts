// 分野の地図（1 つの観点で切った断面）を組む。地図を作る役が返した物（INPUTS_DRAWN の viewpoint、scope、rows、items）の抜き書きを、同じ URL から取り直して照合し、
// 抜き書きが 1 つも残らなかった項目と、無い行を指す項目を外し、残った項目ごとに、残った抜き書きの出どころの種類（kind）から、誰が作っているかの区分（column）を決める。
// 頭に、分野の 1 文（INPUTS_FIELD）、観点の名前（INPUTS_VIEWPOINT）、組んだ日（made。UTC の日付）を付ける。役が使った観点の名前が渡した名前と違えば、組まずに失敗する。
// 取り直しと照合は、抜き書きを取り直すスクリプト（recheck-excerpts）の関数をそのまま使う（照合のやり方を 2 つにしない）。項目を、そちらの言う種類（1 つの id と抜き書きの並び）として渡す。
// 区分の決め方（column）: 残った抜き書きに feature があれば product（世の中が汎用品で作っている）、無くて parts があれば parts（部品は買えるが、組み立ては各社）、
//   無くて practice があれば own（各社が自前で作っている）、どれも無ければ（standard と research だけ）unplaced（誰が作るかを出どころが言わない）。
//   汎用品の出どころが 1 つでもあれば、ほかに自前の事例があっても product にする。道具を入れれば済む所を、欠けと読まないため（オーナーの判断、issue #168）。
// 区分を AI に書かせず、ここで決める訳: 区分は、出どころの種類という、取り直しで残った物の値から決まる（方式設計書の「設計の考え方」の 3）。種類の付け違いは、ここでは止めない。
// 返す物（地図は実行の入力につれて育つので、ファイルにも書き、パスを返す。開発ルールの「値の渡し方は、型を付けた JSON とファイルの 2 通りにする」）:
//   path、field、viewpoint、made、scope、rows、items（残った項目。抜き書きは残った物だけ）、dropped（外した項目と訳）、unchecked（上限を超えて照合しなかった抜き書きの数）、
//   grid（行ごとに、区分ごとの項目の id と名前の並び。行の順は rows のまま）。
import { pageText, recheck, type Status } from "./recheck-excerpts";
import { writeRunFile } from "./run-file";

type Kind = "feature" | "parts" | "practice" | "standard" | "research";
type Excerpt = { id: string; url: string; excerpt: string; kind: Kind; owner: string; published: string };
type Row = { id: string; name: string };
type Item = { id: string; row: string; name: string; phase: string; condition: string; excerpts: Excerpt[] };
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
export function place(rows: Row[], items: Item[], status: Record<string, Status>) {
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
  const kept: (Item & { column: Column })[] = [];
  const dropped: { id: string; name: string; reasons: { excerpt: string; state: string; why: string }[] }[] = [];
  let unchecked = 0;
  for (const item of items) {
    unchecked += item.excerpts.filter((x) => of(item, x).state === "unchecked").length;
    const left = item.excerpts.filter((x) => of(item, x).state === "kept");
    if (!known.has(item.row)) dropped.push({ id: item.id, name: item.name, reasons: [{ excerpt: "", state: "dropped", why: `names no row (${item.row})` }] });
    else if (left.length > 0) kept.push({ ...item, excerpts: left, column: column(left.map((x) => x.kind)) });
    else dropped.push({ id: item.id, name: item.name, reasons: item.excerpts.map((x) => ({ excerpt: x.id, ...of(item, x) })) });
  }
  const cell = (row: string, c: Column) => kept.filter((i) => i.row === row && i.column === c).map(({ id, name }) => ({ id, name }));
  const grid = rows.map((r) => ({ row: r.id, name: r.name, cells: Object.fromEntries(COLUMNS.map((c) => [c, cell(r.id, c)])) }));
  return { rows, items: kept, dropped, unchecked, grid };
}

if (import.meta.main) {
  const drawn: { viewpoint: string; scope: string; rows: Row[]; items: Item[] } = JSON.parse(process.env.INPUTS_DRAWN || "null") ?? fail("INPUTS_DRAWN is not set.");
  const given = (name: string) => (process.env[name] ?? "").trim() || fail(`${name} is not set or empty.`);
  const field = given("INPUTS_FIELD");
  const viewpoint = given("INPUTS_VIEWPOINT");
  if (drawn.viewpoint !== viewpoint) fail(`the map was drawn by viewpoint "${drawn.viewpoint}", not "${viewpoint}" (empty when no viewpoint has that name).`);
  const status = await recheck(drawn.items, pageText);
  const map = { field, viewpoint, made: new Date().toISOString().slice(0, 10), scope: drawn.scope, ...place(drawn.rows, drawn.items, status) };
  const path = writeRunFile("place-items", "map.json", map);
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ path, ...map }));
}
