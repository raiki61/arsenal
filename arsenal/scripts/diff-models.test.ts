// 2 つの断面の差を決めるスクリプト（diff-models.ts）のテスト。
import { expect, test } from "bun:test";
import { diff } from "./diff-models";

const x = (id: string) => ({ id, url: "https://example.org/", excerpt: "an excerpt of more than twenty characters" });
const wi = (id: string, column: string, row = "w1") => ({ id, row, name: `world ${id}`, phase: "any", column, condition: "", excerpts: [x("x1")] });
const oi = (id: string, column: string) => ({ id, row: "r1", name: `ours ${id}`, how: "how", column });
const world = {
  rows: [{ id: "w1", name: "world row" }],
  items: [wi("a", "product"), wi("b", "own"), wi("c", "parts"), wi("t", "product")],
  links: [{ id: "l1", from: "t", to: "b", relation: "removes_need", excerpts: [x("y1")] }],
};
const ours = { rows: [{ id: "r1", name: "our row" }], items: [oi("o1", "own"), oi("o2", "own"), oi("o3", "own")], unstated: [] };

test("差を 4 つの種類に分け、置き場を並べる: 世界にだけある物、こちらにだけある物、作り手の違い、世界のつながりが消す問題", () => {
  const result = diff(world, ours, {
    pairs: [
      { held: "o1", base: "a", why: "same" },
      { held: "o2", base: "b", why: "same" },
    ],
    alone: [{ held: "o3", alternative: "c", sources: ["c/x1"], condition: "when it holds", check: "look at the job", searched: ["world"] }],
    unpaired: [
      { base: "c", searched: ["ours o3", "nothing"] },
      { base: "t", searched: ["x"] },
    ],
  });
  expect(result.lacking.map((l) => [l.world, l.reading])).toEqual([
    ["c", "gap"],
    ["t", "install_a_tool"],
  ]);
  expect(result.ours_only.map((q) => [q.ours, q.alternative?.world, q.sources.length, q.check])).toEqual([["o3", "c", 1, "look at the job"]]);
  expect(result.maker).toEqual([{ ours: "o1", world: "a", ours_column: "own", world_column: "product", reading: "builds_what_a_product_offers" }]);
  // 置き場は、区分が同じ組も含めて、対応のある組の全部を並べる。
  expect(result.placed.map((p) => [p.ours, p.world, p.row, p.ours_column, p.world_column])).toEqual([
    ["o1", "a", "world row", "own", "product"],
    ["o2", "b", "world row", "own", "own"],
  ]);
  expect(result.removed.map((r) => [r.ours, r.need, r.by.world])).toEqual([["o2", "b", "t"]]);
  expect(result.invalid).toEqual([]);
  expect(result.lacking[0]?.searched).toEqual([
    { term: "ours o3", hits: 1 },
    { term: "nothing", hits: 0 },
  ]);
  expect(result.ours_only[0]?.searched[0]?.hits).toBeGreaterThan(0);
});

test("分野の行の、誰が作るかを出どころが言わない物は欠けの候補にし、分野の外の行（上と下の領域）の項目は、区分によらず、見せるだけにする", () => {
  const wide = { ...world, rows: [...world.rows, { id: "w2", name: "below", outside: true }], items: [wi("b", "own"), wi("r", "unplaced"), wi("u", "own", "w2"), wi("v", "product", "w2")], links: [] };
  const unpaired = ["b", "r", "u", "v"].map((base) => ({ base, searched: ["x"] }));
  const result = diff(wide, { ...ours, items: [] }, { pairs: [], alone: [], unpaired });
  expect(result.lacking.map((l) => [l.world, l.row, l.phase, l.reading])).toEqual([
    ["b", "world row", "any", "gap"],
    // 誰が作るかを出どころが言わない物（研究や批判だけが言う物）も、分野の行なら欠けの候補
    ["r", "world row", "any", "gap"],
    ["u", "below", "any", "shown"],
    ["v", "below", "any", "shown"],
  ]);
});

test("答えの形に合わない物は、直さずに訳を付けて返す", () => {
  const result = diff(world, ours, {
    pairs: [
      { held: "o1", base: "zz", why: "" },
      { held: "o2", base: "b", why: "" },
    ],
    alone: [
      { held: "o2", alternative: "", sources: [], condition: "", check: "", searched: [] },
      { held: "o3", alternative: "", sources: ["c/none"], condition: "", check: "", searched: [] },
    ],
    unpaired: [],
  });
  expect(result.invalid.map((i) => i.why).filter((why) => !why.startsWith("an item of the world's cut"))).toEqual([
    "pair names no item of the world's cut (zz)",
    "alone names an item that is in a pair",
    "source names no excerpt of the world's cut (c/none)",
    "an item of our cut is in no pair and has no question",
  ]);
  expect(result.invalid.filter((i) => i.why.startsWith("an item of the world's cut")).map((i) => i.id)).toEqual(["a", "c", "t"]);
});

test("「無い」の跡は、相手の断面の項目の字だけを数え、欄の名前や区分の値には当たらない", () => {
  const result = diff(world, ours, { pairs: [], alone: [], unpaired: [{ base: "a", searched: ["column", "product", "ours o1"] }] });
  expect(result.lacking.find((l) => l.world === "a")?.searched).toEqual([
    { term: "column", hits: 0 },
    { term: "product", hits: 0 },
    { term: "ours o1", hits: 1 },
  ]);
});

test("世界のつながりが、世界の断面に無い項目を指していれば、消された問題にせず、訳を付けて返す", () => {
  const broken = { ...world, links: [{ id: "l9", from: "gone", to: "b", relation: "removes_need", excerpts: [] }] };
  const result = diff(broken, ours, { pairs: [{ held: "o2", base: "b", why: "same" }], alone: [], unpaired: [] });
  expect(result.removed).toEqual([]);
  expect(result.invalid.filter((i) => i.id === "l9").map((i) => i.why)).toEqual(["a link of the world's cut names an item that is not in it"]);
});

test("こちらの断面の書かれていなかった前提は、止めて聞かずに、差の中にそのまま返す", () => {
  const unstated = [{ assumption: "Can the old job be run by hand now?", why: "o1 waits for it" }];
  expect(diff(world, { ...ours, unstated }, { pairs: [], alone: [], unpaired: [] }).unstated).toEqual(unstated);
});
