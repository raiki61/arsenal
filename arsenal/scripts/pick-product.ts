// 崩しにかける段に渡す、汎用品（product）の区分の項目と、地図にあるほかの区分の項目を、地図（INPUTS_MAP のパスのファイル。形は place-items の頭のコメント）から選ぶ。
// 返す物: items（汎用品の区分の項目の、id、名前、行の名前、当てはまる条件と、抜き書きごとの id、URL、出どころの種類。下げる答えが、外す抜き書きを id で名指すため）、
//   others（汎用品でない区分の項目の、id、名前、行の名前）。項目は、観点と分野で決まる大きさに収まる。
// others を渡す訳: 崩しにかける段が、すでに地図にある項目を知らないと、同じ所をもう一度割り、地図の項目が重なる（issue #194）。
import type { Kept, Row } from "./field-items";
import { readRunFile } from "./run-file";

function fail(why: string): never {
  throw new Error(`pick-product: ${why}`);
}
type Map = { rows: Row[]; items: Kept[] };
const rowName = (rows: Row[], i: Kept) => rows.find((r) => r.id === i.row)?.name ?? i.row;
export const products = (map: Map) =>
  map.items
    .filter((i) => i.column === "product")
    .map((i) => ({ id: i.id, name: i.name, row: rowName(map.rows, i), condition: i.condition, excerpts: i.excerpts.map(({ id, url, kind }) => ({ id, url, kind })) }));
export const others = (map: Map) => map.items.filter((i) => i.column !== "product").map((i) => ({ id: i.id, name: i.name, row: rowName(map.rows, i) }));

if (import.meta.main) {
  const map = readRunFile<Map>(process.env.INPUTS_MAP || fail("INPUTS_MAP is not set."));
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ items: products(map), others: others(map) }));
}
