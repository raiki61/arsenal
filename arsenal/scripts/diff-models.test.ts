// 2 つの断面の差を決めるスクリプト（diff-models.ts）のテスト。
import { expect, test } from "bun:test";
import { diff } from "./diff-models";

const x = (id: string) => ({ id, url: "https://example.org/", excerpt: "an excerpt of more than twenty characters" });
const wi = (id: string, column: string) => ({ id, row: "w1", name: `world ${id}`, column, condition: "", excerpts: [x("x1")] });
const oi = (id: string, column: string) => ({ id, row: "r1", name: `ours ${id}`, how: "how", column });
const world = {
  rows: [{ id: "w1", name: "world row" }],
  items: [wi("a", "product"), wi("b", "own"), wi("c", "parts"), wi("t", "product")],
  links: [{ id: "l1", from: "t", to: "b", relation: "removes_need", excerpts: [x("y1")] }],
};
const ours = { rows: [{ id: "r1", name: "our row" }], items: [oi("o1", "own"), oi("o2", "own"), oi("o3", "own")], unstated: [] };

test("差を 4 つの種類に分ける: 世界にだけある物、こちらにだけある物、作り手の違い、世界のつながりが消す問題", () => {
  const result = diff(world, ours, {
    pairs: [
      { ours: "o1", world: "a", why: "same" },
      { ours: "o2", world: "b", why: "same" },
    ],
    alone: [{ ours: "o3", alternative: "c", sources: ["c/x1"], condition: "when it holds", check: "look at the job" }],
  });
  expect(result.lacking.map((l) => [l.world, l.reading])).toEqual([
    ["c", "gap"],
    ["t", "install_a_tool"],
  ]);
  expect(result.ours_only.map((q) => [q.ours, q.alternative?.world, q.sources.length, q.check])).toEqual([["o3", "c", 1, "look at the job"]]);
  expect(result.maker).toEqual([{ ours: "o1", world: "a", ours_column: "own", world_column: "product", reading: "builds_what_a_product_offers" }]);
  expect(result.removed.map((r) => [r.ours, r.need, r.by.world])).toEqual([["o2", "b", "t"]]);
  expect(result.invalid).toEqual([]);
});

test("答えの形に合わない物は、直さずに訳を付けて返す", () => {
  const result = diff(world, ours, {
    pairs: [
      { ours: "o1", world: "zz", why: "" },
      { ours: "o2", world: "b", why: "" },
    ],
    alone: [
      { ours: "o2", alternative: "", sources: [], condition: "", check: "" },
      { ours: "o3", alternative: "", sources: ["c/none"], condition: "", check: "" },
    ],
  });
  expect(result.invalid.map((i) => i.why)).toEqual([
    "pair names no item of the world's cut (zz)",
    "alone names an item that is in a pair",
    "source names no excerpt of the world's cut (c/none)",
    "an item of our cut is in no pair and has no question",
  ]);
});
