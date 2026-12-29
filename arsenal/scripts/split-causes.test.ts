import { expect, test } from "bun:test";
import type { Placed } from "./merge-marks";
import { split } from "./split-causes";

const mark = (id: string, line: number, ...walks: string[]): Placed => ({
  id,
  path: "a.ts",
  line,
  excerpt: "x",
  located: true,
  snags: walks.map((walk) => ({ walk, question: "knows", snag: "s" })),
  look: [],
});
const marks = [mark("m1", 1, "user"), mark("m2", 2, "user", "value", "value"), mark("m3", 3, "time")];

test("原因に番号を付け、印を全文に戻し、入らなかった印、2 つの原因に入った印、無い番号を返す", () => {
  const { causes, misplaced } = split(
    [
      { kind: "owns", cause: "a", marks: ["m1", "m2", "m2"] },
      { kind: "fails", cause: "b", marks: ["m2", "m9"] },
    ],
    marks,
  );
  expect(causes.map(({ id, kind, marks: own }) => [id, kind, own.map((m) => m.id)])).toEqual([
    ["c1", "owns", ["m1", "m2"]],
    ["c2", "fails", ["m2"]],
  ]);
  expect({ ...misplaced, missing: misplaced.missing.map((m) => m.id), repeated: misplaced.repeated.map((m) => m.id) }).toEqual({ missing: ["m3"], repeated: ["m2"], unknown: ["m9"] });
});

test("2 本以上の道が止まった場所と、ファイルと種類ごとの数を、固まりとして返す", () => {
  const { clusters } = split([{ kind: "owns", cause: "a", marks: ["m1", "m2", "m3"] }], marks);
  expect(clusters.places).toEqual([{ path: "a.ts", line: 2, marks: 3, walks: ["user", "value"], kinds: ["owns"] }]);
  expect(clusters.files).toEqual([{ path: "a.ts", marks: 5, walks: ["user", "value", "time"], kinds: ["owns"] }]);
  expect(clusters.kinds).toEqual([{ kind: "owns", causes: 1, places: 3 }]);
});
