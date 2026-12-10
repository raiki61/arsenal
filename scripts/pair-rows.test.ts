// 比べる相手の行を組むスクリプト（pair-rows.ts）のテスト。
import { expect, test } from "bun:test";
import { join } from "node:path";

const classes = [
  { id: "c1", problem: "p1", deps: [{ name: "hono" }], members: [{ n: 1, proposed: "m", level: "line" }] },
  { id: "c2", problem: "p2", deps: [], members: [{ n: 2, proposed: "m", level: "line" }] },
];
const row = (over: object) => ({ kind: "product", name: "a", version: "", layer: "architecture", practice: "does it", sources: [], applies: "", not_applies: "", found: true, searched: [], ...over });
const found = {
  classes: [
    {
      id: "c1",
      excerpts: [
        { id: "x1", url: "https://a.example.org/1", excerpt: "kept text" },
        { id: "x2", url: "https://a.example.org/2", excerpt: "dropped text" },
      ],
      rows: [row({ sources: ["x1", "x2"] }), row({ kind: "standard", sources: ["x2"], not_applies: "not for b" })],
    },
  ],
};
const general = { classes: [{ id: "c1", general: "two parts", layer: "contract", not_found: false }] };
const checked = { status: { "c1/x1": { state: "kept" }, "c1/x2": { state: "dropped" } } };
function run() {
  const env = {
    PATH: process.env.PATH ?? "",
    INPUTS_CLASSES: JSON.stringify({ classes }),
    INPUTS_FOUND: JSON.stringify(found),
    INPUTS_GENERAL: JSON.stringify(general),
    INPUTS_CHECKED: JSON.stringify(checked),
  };
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "pair-rows.ts")], { env });
  if (child.exitCode !== 0) throw new Error(child.stderr.toString());
  return JSON.parse(child.stdout.toString());
}

test("照合に残った抜き書きだけを出どころにし、残らない行は knowledge にし、合わない事の抜き書きが残らない行に印を付け、一般の構造を G の行にする", () => {
  const [c1] = run().classes;
  expect(c1.rows.map((r: { id: string; basis: string; sources: { url: string }[] }) => [r.id, r.basis, r.sources.map((s) => s.url)])).toEqual([
    ["R1", "web", ["https://a.example.org/1"]],
    ["R2", "knowledge", []],
    ["G", "knowledge", []],
  ]);
  expect(c1.rows[1].not_applies_unchecked).toBe(true);
  expect(c1.rows[2]).toMatchObject({ kind: "general", layer: "contract", practice: "two parts", found: true });
});

test("探す役が答えなかった種類は、訳を付けて比べに渡さず、依存と製品の行が無いことを notes に残す", () => {
  const out = run();
  expect(out.classes[1].missing).toBe("the searcher returned nothing for this class");
  expect(out.compare.map((c: { id: string }) => c.id)).toEqual(["c1"]);
  expect(JSON.stringify(out.compare)).not.toContain("https://");
  expect(out.notes).toEqual(["c1: no row for the dependency hono"]);
});
