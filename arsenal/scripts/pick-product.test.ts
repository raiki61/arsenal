// 崩しにかける項目を選ぶスクリプト（pick-product.ts）のテスト。
import { expect, test } from "bun:test";
import { products } from "./pick-product";

test("汎用品の区分の項目だけを、行の名前を付けて選ぶ", () => {
  const item = (id: string, column: "product" | "own") => ({ id, row: "r1", name: id, phase: "any", condition: "c", column, excerpts: [] });
  expect(products({ rows: [{ id: "r1", name: "row one" }], items: [item("a", "product"), item("b", "own")] })).toEqual([{ id: "a", name: "a", row: "row one", condition: "c", excerpts: [] }]);
});
