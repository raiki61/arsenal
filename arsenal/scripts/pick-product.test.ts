// 崩しにかける項目を選ぶスクリプト（pick-product.ts）のテスト。
import { expect, test } from "bun:test";
import { others, products } from "./pick-product";

const item = (id: string, column: "product" | "parts" | "own" | "unplaced") => ({ id, row: "r1", name: id, phase: "any", condition: "c", column, excerpts: [] });
const map = { rows: [{ id: "r1", name: "row one" }], items: [item("a", "product"), item("b", "own"), item("a~1", "parts"), item("u", "unplaced")] };

test("汎用品の区分の項目だけを、行の名前を付けて選ぶ", () => {
  expect(products(map)).toEqual([{ id: "a", name: "a", row: "row one", condition: "c", excerpts: [] }]);
});

test("汎用品でない区分の項目を、前の回に割った所と区分の分からない物も含めて、行の名前を付けて選ぶ", () => {
  expect(others(map)).toEqual([
    { id: "b", name: "b", row: "row one" },
    { id: "a~1", name: "a~1", row: "row one" },
    { id: "u", name: "u", row: "row one" },
  ]);
});
