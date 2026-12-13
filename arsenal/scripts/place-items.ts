// 分野の地図を組む。地図を作る役が返した項目（INPUTS_DRAWN の items と scope）の抜き書きを、同じ URL から取り直して照合し、抜き書きが 1 つも残らなかった項目を外し、
// 残った項目ごとに、残った抜き書きの出どころの種類（kind）から、誰が作っているかの区分（column）を決める。分野の 1 文（INPUTS_FIELD）と、組んだ日（made。UTC の日付）を頭に付ける。
// 取り直しと照合は、抜き書きを取り直すスクリプト（recheck-excerpts）の関数をそのまま使う（照合のやり方を 2 つにしない）。項目を、そちらの言う種類（1 つの id と抜き書きの並び）として渡す。
// 区分の決め方（place）: 残った抜き書きに feature があれば product（世の中が汎用品で作っている）、無くて parts があれば parts（部品は買えるが、組み立ては各社）、
//   無くて practice があれば own（各社が自前で作っている）、どれも無ければ（standard と research だけ）unplaced（誰が作るかを出どころが言わない）。
//   汎用品の出どころが 1 つでもあれば、ほかに自前の事例があっても product にする。道具を入れれば済む所を、欠けと読まないため（オーナーの判断、issue #168）。
// 区分を AI に書かせず、ここで決める訳: 区分は、出どころの種類という、取り直しで残った物の値から決まる（方式設計書の「設計の考え方」の 3）。種類の付け違いは、ここでは止めない。
// 返す物（地図は実行の入力につれて育つので、ファイルにも書き、パスを返す。開発ルールの「値の渡し方は、型を付けた JSON とファイルの 2 通りにする」）:
//   path、field、made、scope、items（残った項目。抜き書きは残った物だけ）、dropped（外した項目と、抜き書きごとの訳）、unchecked（上限を超えて照合しなかった抜き書きの数）、
//   grid（領域〔above、field、below〕ごと、区分ごとの項目の数）。
import { pageText, recheck, type Status } from "./recheck-excerpts";
import { writeRunFile } from "./run-file";

type Kind = "feature" | "parts" | "practice" | "standard" | "research";
type Excerpt = { id: string; url: string; excerpt: string; kind: Kind; owner: string; published: string };
type Item = { id: string; region: "above" | "field" | "below"; name: string; phase: string; condition: string; excerpts: Excerpt[] };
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
export function place(items: Item[], status: Record<string, Status>) {
  const ids = items.map((i) => i.id);
  if (new Set(ids).size < ids.length) fail("two items have the same id, so their excerpts cannot be told apart.");
  const of = (item: Item, x: Excerpt) => status[`${item.id}/${x.id}`] ?? fail(`no recheck status for ${item.id}/${x.id}.`);
  const kept: (Item & { column: Column })[] = [];
  const dropped: { id: string; name: string; reasons: { excerpt: string; state: string; why: string }[] }[] = [];
  let unchecked = 0;
  for (const item of items) {
    const left = item.excerpts.filter((x) => of(item, x).state === "kept");
    unchecked += item.excerpts.filter((x) => of(item, x).state === "unchecked").length;
    if (left.length > 0) kept.push({ ...item, excerpts: left, column: column(left.map((x) => x.kind)) });
    else dropped.push({ id: item.id, name: item.name, reasons: item.excerpts.map((x) => ({ excerpt: x.id, ...of(item, x) })) });
  }
  const grid = Object.fromEntries(
    (["above", "field", "below"] as const).map((region) => [region, Object.fromEntries(COLUMNS.map((c) => [c, kept.filter((i) => i.region === region && i.column === c).length]))]),
  );
  return { items: kept, dropped, unchecked, grid };
}

if (import.meta.main) {
  const drawn: { scope: string; items: Item[] } = JSON.parse(process.env.INPUTS_DRAWN || "null") ?? fail("INPUTS_DRAWN is not set.");
  const field = (process.env.INPUTS_FIELD ?? "").trim() || fail("INPUTS_FIELD is not set or empty.");
  const status = await recheck(drawn.items, pageText);
  const map = { field, made: new Date().toISOString().slice(0, 10), scope: drawn.scope, ...place(drawn.items, status) };
  const path = writeRunFile("place-items", "map.json", map);
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ path, ...map }));
}
