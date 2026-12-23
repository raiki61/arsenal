// 崩しにかけた答えを地図に当てるスクリプト（split-items.ts）のテスト。取り直しは、照合の結果（状態）を渡して確かめる。
import { expect, test } from "bun:test";
import { split } from "./split-items";

const x = (id: string, kind: "feature" | "parts") => ({ id, url: "https://example.org/a", excerpt: "an excerpt of more than twenty characters", kind, owner: "o", published: "" });
const item = (id: string, excerpts: ReturnType<typeof x>[], column: "product" | "parts" = "product") => ({
  id,
  row: "r1",
  name: `name ${id}`,
  phase: "any",
  condition: "",
  column,
  excerpts: excerpts.map((e) => ({ ...e, searched: true })),
});
const map = () => ({
  rows: [{ id: "r1", name: "row" }],
  items: [item("a", [x("x1", "feature")]), item("b", [x("x1", "feature"), x("x2", "parts")]), item("c", [x("x1", "parts")], "parts")],
  dropped: [],
  sources: { candidates: 1 },
});
const none = { name: "", part: { name: "", condition: "", excerpts: [] }, drop: [], queries: ["q"] };

test("割った所は取り直しで残れば別の項目に足し、名前を替え、下げた所は抜き書きを外して区分を決め直す", () => {
  const got = {
    challenges: [
      { ...none, item: "a", outcome: "split" as const, name: "a by the product", part: { name: "a by the user", condition: "", excerpts: [x("y1", "parts")] } },
      { ...none, item: "b", outcome: "lower" as const, drop: ["x1"] },
      { ...none, item: "c", outcome: "held" as const },
    ],
    candidates: [{ url: "https://example.org/a" }],
  };
  const { map: after, invalid } = split(map(), got, { "a~/y1": { state: "kept", why: "" } });
  expect(after.items.map((i) => [i.id, i.name, i.column])).toEqual([
    ["a", "a by the product", "product"],
    ["b", "name b", "parts"],
    ["c", "name c", "parts"],
    ["a~", "a by the user", "parts"],
  ]);
  expect(invalid).toEqual([{ item: "c", why: "not an item of the product column" }]);
  expect(after.challenges?.length).toBe(3);
});

test("割った所の抜き書きが取り直しで残らなければ、足さず、元の項目の名前も替えない", () => {
  const got = { challenges: [{ ...none, item: "a", outcome: "split" as const, name: "new", part: { name: "p", condition: "", excerpts: [x("y1", "parts")] } }], candidates: [] };
  const { map: after } = split(map(), got, { "a~/y1": { state: "dropped", why: "the fetch answered 404" } });
  expect([after.items.length, after.items[0]?.name]).toEqual([3, "name a"]);
});

test("下げて抜き書きが残らない項目を外すと、その項目を端に持つつながりも外し、訳を付けて外した物に入れる", () => {
  const withLink = { ...map(), links: [{ id: "l1", from: "a", to: "c", relation: "removes_need", excerpts: [] }] };
  const got = { challenges: [{ ...none, item: "a", outcome: "lower" as const, drop: ["x1"] }], candidates: [] };
  const { map: after } = split(withLink, got, {});
  expect(after.links).toEqual([]);
  expect(after.dropped.map((d) => (d as { id: string }).id)).toEqual(["a", "l1"]);
});

test("当てられなかった答え（地図に無い項目、名前の無い narrow、抜き書きに合わない drop の lower）は、当てずに、訳を付けて返す", () => {
  const got = {
    challenges: [
      { ...none, item: "a", outcome: "held" as const },
      { ...none, item: "zz", outcome: "split" as const },
      { ...none, item: "a", outcome: "narrow" as const },
      { ...none, item: "b", outcome: "lower" as const, drop: ["x9"] },
    ],
    candidates: [],
  };
  const { map: after, invalid } = split(map(), got, {});
  expect(after.items).toEqual(map().items);
  expect(invalid).toEqual([
    { item: "zz", why: "names no item of the map" },
    { item: "a", why: "narrow with no name" },
    { item: "b", why: "drop names no excerpt of the item" },
  ]);
});
