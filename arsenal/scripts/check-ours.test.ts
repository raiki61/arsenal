// こちらの断面の根拠を確かめるスクリプト（check-ours.ts）のテスト。ファイルは、読む関数に偽の中身を渡して確かめる。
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
const files: Record<string, string> = { "docs/plan.md": "The old job runs\n  once a night." };

test("根拠は、相談の文かファイルに空白を詰めて字のまま在る物だけを残し、区分は残った根拠の種類から決め、前提があれば問いを作る", () => {
  const ours = {
    viewpoint: "system",
    rows,
    items: [
      item("o1", "r1", [
        { where: "subject", quote: "we wait overnight", kind: "builds_own" },
        { where: "docs/plan.md", quote: "The old job runs once a night.", kind: "uses_product" },
      ]),
      item("o2", "r1", [{ where: "docs/plan.md", quote: "not in the file", kind: "builds_own" }]),
      item("o3", "r9", [{ where: "subject", quote: "we wait overnight", kind: "builds_own" }]),
    ],
    unstated: [{ assumption: "Can the old job be run by hand now?", why: "o1 waits for it" }],
  };
  const { cut, ask, question } = check(ours, "Today we wait   overnight for it.", (p) => files[p]);
  expect(cut.items.map((i) => [i.id, i.column, i.evidence.length])).toEqual([["o1", "product", 2]]);
  expect(cut.dropped.map((d) => [d.id, d.why])).toEqual([
    ["o2", "no evidence is found word for word where it says"],
    ["o3", "names no row (r9)"],
  ]);
  expect(ask).toBe("yes");
  expect(question).toBe("1. Can the old job be run by hand now? (o1 waits for it)");
});

test("書かれていなかった前提が無ければ問わず、同じ id は黙って通さずに失敗する", () => {
  const ours = { viewpoint: "system", rows, items: [item("o1", "r1", [{ where: "subject", quote: "a b", kind: "unsaid" }])], unstated: [] };
  const { cut, ask, question } = check(ours, "a b", () => undefined);
  expect([cut.items[0]?.column, ask, question]).toEqual(["unplaced", "no", ""]);
  expect(() => check({ ...ours, items: [...ours.items, ...ours.items] }, "a b", () => undefined)).toThrow("same id");
});
