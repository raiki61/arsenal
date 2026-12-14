// こちらの断面の根拠を確かめるスクリプト（check-ours.ts）のテスト。
import { expect, test } from "bun:test";
import { check } from "./check-ours";

const rows = [{ id: "r1", name: "row" }];
const item = (id: string, row: string, evidence: { where: string; quote: string; kind: "uses_product" | "assembles_parts" | "builds_own" | "unsaid" }[]) => ({
  id,
  row,
  name: `name ${id}`,
  how: "how",
  evidence,
});
test("根拠は、渡された一節（where で指す）に空白を詰めて字のまま在る物だけを残し（一節でない where は無い根拠）、区分は残った根拠の種類から決め、書かれていなかった前提はそのまま残す", () => {
  const ours = {
    viewpoint: "system",
    rows,
    items: [
      item("o1", "r1", [
        { where: "mechanism 1", quote: "we wait overnight", kind: "builds_own" },
        { where: "mechanism 2", quote: "Another line.", kind: "uses_product" },
      ]),
      item("o2", "r1", [{ where: "docs/plan.md", quote: "not in the file", kind: "builds_own" }]),
      item("o3", "r9", [{ where: "mechanism 1", quote: "we wait overnight", kind: "builds_own" }]),
      item("o4", "r1", [{ where: "mechanism 2", quote: "we wait overnight", kind: "builds_own" }]),
    ],
    unstated: [{ assumption: "Can the old job be run by hand now?", why: "o1 waits for it" }],
  };
  const passages = [
    { where: "mechanism 1", text: "Today we wait   overnight for it." },
    { where: "mechanism 2", text: "Another line." },
  ];
  const cut = check(ours, passages);
  expect(cut.items.map((i) => [i.id, i.column, i.evidence.length])).toEqual([["o1", "product", 2]]);
  expect(cut.dropped.map((d) => [d.id, d.why])).toEqual([
    ["o2", "no evidence is found word for word where it says"],
    ["o3", "names no row (r9)"],
    ["o4", "no evidence is found word for word where it says"],
  ]);
  expect(cut.unstated).toEqual(ours.unstated);
});

test("根拠が unsaid だけの項目は unplaced に置き、同じ id は黙って通さずに失敗する", () => {
  const ours = { viewpoint: "system", rows, items: [item("o1", "r1", [{ where: "m", quote: "a b", kind: "unsaid" }])], unstated: [] };
  expect(check(ours, [{ where: "m", text: "a b" }]).items[0]?.column).toBe("unplaced");
  expect(() => check({ ...ours, items: [...ours.items, ...ours.items] }, [{ where: "m", text: "a b" }])).toThrow("same id");
});
