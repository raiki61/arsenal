// 地図の空いた所を出すスクリプト（find-gaps.ts）のテスト。
import { expect, test } from "bun:test";
import { gaps } from "./find-gaps";

test("空いた所は、行と、誰が作るかの 3 つの区分の組のうち、項目の無い物で、出どころが言わない区分は数えない", () => {
  const cells = (product: string[]) => ({ product: product.map((name) => ({ id: name, name })), parts: [], own: [], unplaced: [{ id: "u", name: "u" }] });
  const result = gaps(
    [
      { row: "r1", name: "first", cells: cells(["a"]) },
      { row: "r2", name: "second", cells: cells([]) },
    ],
    [
      { phase: "production", column: "product" },
      { phase: "any", column: "own" },
      { phase: "pre_release", column: "unplaced" },
    ],
  );
  expect(result.empty.map((e) => `${e.row}/${e.column}`)).toEqual(["r1/parts", "r1/own", "r2/product", "r2/parts", "r2/own"]);
  expect(result.rows[0]?.cells.product).toEqual(["a"]);
  // 時期で切ったときの空いた所は、誰かが作ると言える区分の項目が 1 つも無い時期。出どころが言わない区分の項目しか無い時期も、空いた所に数える。
  expect(result.phases).toEqual(["development", "pre_release", "improvement"]);
});
