// 地図の空いた所を出すスクリプト（find-gaps.ts）のテスト。
import { expect, test } from "bun:test";
import { gaps } from "./find-gaps";

test("空いた所は、行と、誰が作るかの 3 つの区分の組のうち、項目の無い物で、出どころが言わない区分は数えない", () => {
  const cells = (product: string[]) => ({ product: product.map((name) => ({ id: name, name })), parts: [], own: [], unplaced: [{ id: "u", name: "u" }] });
  const result = gaps([
    { row: "r1", name: "first", cells: cells(["a"]) },
    { row: "r2", name: "second", cells: cells([]) },
  ]);
  expect(result.empty.map((e) => `${e.row}/${e.column}`)).toEqual(["r1/parts", "r1/own", "r2/product", "r2/parts", "r2/own"]);
  expect(result.rows[0]?.cells.product).toEqual(["a"]);
});
