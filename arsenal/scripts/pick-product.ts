// 崩しにかける段に渡す、汎用品（product）の区分の項目と、地図にあるほかの区分の項目を、今の地図から選ぶ。
// 今の地図は、前の回の割る段の結果（INPUTS_PREV の path。最初の回は空）があればそれ、無ければ最初の地図（INPUTS_FIRST のパスのファイル）である。形は place-items の頭のコメント。
// 返す物: path（今の地図のファイル）、items（汎用品の区分の項目の、id、名前、行の名前、当てはまる条件と、抜き書きごとの id、URL、出どころの種類。下げる答えが、外す抜き書きを id で名指すため）、
//   others（汎用品でない区分の項目の、id、名前、行の名前）。前の回に割った所は、抜き書きで決まる区分に従い、others か items のどちらかに入る。項目は、観点と分野で決まる大きさに収まる。
// others を渡す訳: 崩しにかける段は回ごとに別の会話で、前の回に割った所を知らず、同じ項目から同じ所を回ごとに割り直した。地図の項目が重なり、割り直しが崩れた数に入って 0 の回が来ず、上限の回まで回った（issue #194）。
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
  const prev: { path?: string } | null = JSON.parse(process.env.INPUTS_PREV || "null");
  const path = prev?.path || process.env.INPUTS_FIRST || fail("INPUTS_FIRST is not set.");
  const map = readRunFile<Map>(path);
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ path, items: products(map), others: others(map) }));
}
