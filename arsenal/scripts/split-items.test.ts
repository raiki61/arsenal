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

test("割った所は取り直しで残れば別の項目に足し、名前を替え、下げた所は抜き書きを外して区分を決め直し、崩れた数を数える", () => {
  const got = {
    challenges: [
      { ...none, item: "a", outcome: "split" as const, name: "a by the product", part: { name: "a by the user", condition: "", excerpts: [x("y1", "parts")] } },
      { ...none, item: "b", outcome: "lower" as const, drop: ["x1"] },
      { ...none, item: "c", outcome: "held" as const },
    ],
    candidates: [{ url: "https://example.org/a" }],
  };
  const { map: after, collapsed, invalid } = split(map(), got, { "a~1/y1": { state: "kept", why: "" } }, 1);
  expect(after.items.map((i) => [i.id, i.name, i.column])).toEqual([
    ["a", "a by the product", "product"],
    ["b", "name b", "parts"],
    ["c", "name c", "parts"],
    ["a~1", "a by the user", "parts"],
  ]);
  expect(collapsed).toBe(2);
  expect(invalid).toEqual([{ item: "c", why: "not an item of the product column" }]);
  expect(after.challenges?.length).toBe(3);
});

test("割った所の抜き書きが取り直しで残らなければ、足さず、崩れた数に数えない", () => {
  const got = { challenges: [{ ...none, item: "a", outcome: "split" as const, name: "new", part: { name: "p", condition: "", excerpts: [x("y1", "parts")] } }], candidates: [] };
  const { map: after, collapsed } = split(map(), got, { "a~1/y1": { state: "dropped", why: "the fetch answered 404" } }, 1);
  expect([after.items.length, after.items[0]?.name, collapsed]).toEqual([3, "name a", 0]);
});

test("下げて抜き書きが残らない項目を外すと、その項目を端に持つつながりも外し、訳を付けて外した物に入れる", () => {
  const withLink = { ...map(), links: [{ id: "l1", from: "a", to: "c", relation: "removes_need", excerpts: [] }] };
  const got = { challenges: [{ ...none, item: "a", outcome: "lower" as const, drop: ["x1"] }], candidates: [] };
  const { map: after } = split(withLink, got, {}, 1);
  expect(after.links).toEqual([]);
  expect(after.dropped.map((d) => (d as { id: string }).id)).toEqual(["a", "l1"]);
});

test("当てられなかった答えは崩れなかったに数えず、それが出た回は止める判定の 0 の回にせず、訳を付けて返す", () => {
  const got = {
    challenges: [
      { ...none, item: "a", outcome: "held" as const },
      { ...none, item: "zz", outcome: "split" as const },
    ],
    candidates: [],
  };
  const zeroBefore = { collapsed: 0, invalid: [] };
  const unmatched = split(map(), got, {}, 2, zeroBefore);
  expect([unmatched.collapsed, unmatched.done]).toEqual([0, false]);
  expect(unmatched.invalid).toEqual([{ item: "zz", why: "names no item of the map" }]);
  const held = { challenges: [{ ...none, item: "a", outcome: "held" as const }], candidates: [] };
  expect(split(map(), held, {}, 3, { collapsed: 0, invalid: unmatched.invalid }).done).toBe(false);
  expect(split(map(), held, {}, 3, zeroBefore).done).toBe(true);
  expect(split(map(), held, {}, 1).done).toBe(false);
});
