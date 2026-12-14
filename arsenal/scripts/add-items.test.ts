// 地図に項目を足すスクリプト（add-items.ts）のテスト。取り直しは、照合の結果（状態）を渡して確かめる。
import { expect, test } from "bun:test";
import { add } from "./add-items";

const x = (id: string) => ({ id, url: "https://example.org/a", excerpt: "an excerpt of more than twenty characters", kind: "parts" as const, owner: "o", published: "" });
const map = { rows: [{ id: "r1", name: "row" }], items: [], dropped: [], unchecked: 0, sources: { candidates: 4 }, trail: [{ target: "old", queries: ["q0"] }] };

test("足す項目は id に + を付けて取り直しの結果で残し、区分と searched を付け、見つからなかった所を探した語と一緒に跡に足す", () => {
  const hunted = {
    items: [
      { id: "h1", row: "r1", name: "kept", phase: "any", condition: "", excerpts: [x("x1")] },
      { id: "h2", row: "r1", name: "gone", phase: "any", condition: "", excerpts: [x("x1")] },
    ],
    candidates: [{ url: "https://example.org/a" }],
    misses: [{ target: "r1 own", queries: ["q1", "q2"] }],
  };
  const result = add(map, hunted, { "+h1/x1": { state: "kept", why: "" }, "+h2/x1": { state: "dropped", why: "the fetch answered 404" } });
  expect(result.items.map((i) => [i.id, i.column, i.excerpts[0]?.searched])).toEqual([["+h1", "parts", true]]);
  expect(result.dropped.length).toBe(1);
  expect(result.added).toBe(1);
  expect(result.sources).toEqual({ candidates: 5, searched: 1, remembered: 0 });
  expect(result.trail.map((t) => t.target)).toEqual(["old", "r1 own"]);
  expect(result.grid[0]?.cells.parts).toEqual([{ id: "+h1", name: "kept" }]);
});
