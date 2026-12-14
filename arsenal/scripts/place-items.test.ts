// 分野の地図を組むスクリプト（place-items.ts）と、共有の field-items の区分と URL の決め方のテスト。取り直しは、抜き書きを取り直すスクリプトのテストが確かめるので、ここでは照合の結果（状態）を渡して確かめる。
import { expect, test } from "bun:test";
import { column, urlKey } from "./field-items";
import { place } from "./place-items";

const x = (id: string, kind: "feature" | "parts" | "practice" | "standard" | "research") => ({
  id,
  url: "https://example.org/",
  excerpt: "an excerpt of more than twenty characters",
  kind,
  owner: "o",
  published: "",
});
const item = (id: string, row: string, excerpts: ReturnType<typeof x>[]) => ({ id, row, name: `name ${id}`, phase: "any", condition: "", excerpts });
const rows = [
  { id: "r1", name: "first" },
  { id: "r2", name: "second" },
];
const kept = { state: "kept" as const, why: "" };
const dropped = { state: "dropped" as const, why: "the fetch answered 404" };

test("区分は、汎用品、部品、自前の順に、残った出どころの種類の最も上で決まり、標準と研究だけなら決めない", () => {
  expect(column(["practice", "feature"])).toBe("product");
  expect(column(["practice", "parts"])).toBe("parts");
  expect(column(["research", "practice"])).toBe("own");
  expect(column(["standard", "research"])).toBe("unplaced");
});

test("落ちた抜き書きは区分に数えず、抜き書きが残らない項目と無い行を指す項目は訳を付けて外し、行ごと区分ごとの項目を行の順に返す", () => {
  const items = [item("m1", "r2", [x("x1", "feature"), x("x2", "practice")]), item("m2", "r1", [x("x1", "feature")]), item("m3", "r1", [x("x1", "research")]), item("m4", "r9", [x("x1", "feature")])];
  const result = place(rows, items, [], { "m1/x1": dropped, "m1/x2": kept, "m2/x1": dropped, "m3/x1": { state: "unchecked", why: "over the cap of 6 excerpts" }, "m4/x1": kept }, [
    "https://EXAMPLE.org/#top",
  ]);
  expect(result.items.map((i) => [i.id, i.column, i.excerpts.map((e) => e.id)])).toEqual([["m1", "own", ["x2"]]]);
  expect(result.dropped).toEqual([
    { id: "m2", name: "name m2", reasons: [{ excerpt: "x1", ...dropped }] },
    { id: "m3", name: "name m3", reasons: [{ excerpt: "x1", state: "unchecked", why: "over the cap of 6 excerpts" }] },
    { id: "m4", name: "name m4", reasons: [{ excerpt: "", state: "dropped", why: "names no row (r9)" }] },
  ]);
  expect(result.unchecked).toBe(1);
  expect(result.items[0]?.excerpts[0]?.searched).toBe(true);
  expect(result.sources).toEqual({ candidates: 1, searched: 1, remembered: 0 });
  expect(result.grid).toEqual([
    { row: "r1", name: "first", cells: { product: [], parts: [], own: [], unplaced: [] } },
    { row: "r2", name: "second", cells: { product: [], parts: [], own: [{ id: "m1", name: "name m1" }], unplaced: [] } },
  ]);
});

test("同じ id の行か項目と、照合の結果の無い抜き書きは、黙って通さずに失敗する", () => {
  expect(() => place([rows[0], rows[0]] as typeof rows, [], [], {}, ["https://example.org/"])).toThrow("two rows have the same id");
  expect(() => place(rows, [item("m1", "r1", []), item("m1", "r1", [])], [], {}, ["https://example.org/"])).toThrow("two items have the same id");
  expect(() => place(rows, [item("m1", "r1", [x("x1", "feature")])], [], {}, ["https://example.org/"])).toThrow("no recheck status for m1/x1");
});

test("検索の候補が無いときと、検索で見つけた出どころが 1 つも残らないときは、地図を組まずに失敗する", () => {
  const items = [item("m1", "r1", [x("x1", "feature")])];
  expect(() => place(rows, items, [], { "m1/x1": kept }, [])).toThrow("no candidate");
  expect(() => place(rows, items, [], { "m1/x1": kept }, ["https://example.com/other"])).toThrow("no source found by search");
});

test("同じ URL かは、# より後と末尾の / と host の大小を見ずに比べ、道の大小は見る", () => {
  expect(urlKey("https://Example.ORG/Docs/#a")).toBe(urlKey("https://example.org/Docs"));
  expect(urlKey("https://example.org/Docs")).not.toBe(urlKey("https://example.org/docs"));
});

test("つながりは、両端の項目が残り、抜き書きが取り直しで残ったときだけ残す", () => {
  const items = [item("a", "r1", [x("x1", "feature")]), item("b", "r1", [x("x1", "practice")])];
  const link = (id: string, to: string) => ({ id, from: "a", to, relation: "removes_need", excerpts: [x("y1", "practice")] });
  const status = { "a/x1": kept, "b/x1": kept, "~l1/y1": kept, "~l2/y1": dropped, "~l3/y1": kept };
  const result = place(rows, items, [link("l1", "b"), link("l2", "b"), link("l3", "gone")], status, ["https://example.org/"]);
  expect(result.links.map((l) => l.id)).toEqual(["l1"]);
  expect(result.dropped.map((d) => [d.id, d.reasons[0]?.why])).toEqual([
    ["l3", "an end is not a kept item"],
    ["l2", "no excerpt of the link was found again"],
  ]);
});
