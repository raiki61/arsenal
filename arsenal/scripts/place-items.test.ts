// 分野の地図を組むスクリプト（place-items.ts）のテスト。取り直しは、抜き書きを取り直すスクリプトのテストが確かめるので、ここでは照合の結果（状態）を渡して確かめる。
import { expect, test } from "bun:test";
import { column, place } from "./place-items";

const x = (id: string, kind: "feature" | "parts" | "practice" | "standard" | "research") => ({
  id,
  url: "https://example.org/",
  excerpt: "an excerpt of more than twenty characters",
  kind,
  owner: "o",
  published: "",
});
const item = (id: string, region: "above" | "field" | "below", excerpts: ReturnType<typeof x>[]) => ({ id, region, name: `name ${id}`, phase: "any", condition: "", excerpts });
const kept = { state: "kept" as const, why: "" };
const dropped = { state: "dropped" as const, why: "the fetch answered 404" };

test("区分は、汎用品、部品、自前の順に、残った出どころの種類の最も上で決まり、標準と研究だけなら決めない", () => {
  expect(column(["practice", "feature"])).toBe("product");
  expect(column(["practice", "parts"])).toBe("parts");
  expect(column(["research", "practice"])).toBe("own");
  expect(column(["standard", "research"])).toBe("unplaced");
});

test("落ちた抜き書きは区分に数えず、抜き書きが 1 つも残らない項目は訳を付けて外し、升ごとの数を返す", () => {
  const items = [item("m1", "field", [x("x1", "feature"), x("x2", "practice")]), item("m2", "field", [x("x1", "feature")]), item("m3", "below", [x("x1", "research")])];
  const result = place(items, { "m1/x1": dropped, "m1/x2": kept, "m2/x1": dropped, "m3/x1": { state: "unchecked", why: "over the cap of 6 excerpts" } });
  expect(result.items.map((i) => [i.id, i.column, i.excerpts.map((e) => e.id)])).toEqual([["m1", "own", ["x2"]]]);
  expect(result.dropped).toEqual([
    { id: "m2", name: "name m2", reasons: [{ excerpt: "x1", ...dropped }] },
    { id: "m3", name: "name m3", reasons: [{ excerpt: "x1", state: "unchecked", why: "over the cap of 6 excerpts" }] },
  ]);
  expect(result.unchecked).toBe(1);
  expect(result.grid.field).toEqual({ product: 0, parts: 0, own: 1, unplaced: 0 });
});

test("同じ id の項目と、照合の結果の無い抜き書きは、黙って通さずに失敗する", () => {
  expect(() => place([item("m1", "field", []), item("m1", "field", [])], {})).toThrow("same id");
  expect(() => place([item("m1", "field", [x("x1", "feature")])], {})).toThrow("no recheck status for m1/x1");
});
