// 比べる世の中のやり方を組むスクリプト（pair-rows.ts）のテスト。
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const classes = [
  { id: "c1", problem: "p1", deps: [{ name: "hono" }], members: [{ n: 1, proposed: "m", level: "line" }] },
  { id: "c2", problem: "p2", deps: [], members: [{ n: 2, proposed: "m", level: "line" }] },
];
const row = (over: object) => ({ kind: "product", name: "a", version: "", layer: "architecture", practice: "does it", sources: [], found: true, ...over });
const found = {
  classes: [
    {
      id: "c1",
      excerpts: [
        { id: "x1", url: "https://a.example.org/1", excerpt: "kept text" },
        { id: "x2", url: "https://a.example.org/2", excerpt: "dropped text" },
      ],
      rows: [row({ sources: ["x1", "x2"] }), row({ kind: "standard", sources: ["x2", "x9"] })],
    },
  ],
};
const checked = { status: { "c1/x1": { state: "kept" }, "c1/x2": { state: "dropped" } } };
// 種類はファイルで受け取り、classes と notes はファイルに書いて path を返すので、出力の compare と path に、path のファイルの中身を並べて返す。
function run() {
  const dir = mkdtempSync(join(tmpdir(), "pair-rows-"));
  writeFileSync(join(dir, "classes.json"), JSON.stringify({ classes }));
  const env = {
    PATH: process.env.PATH ?? "",
    ARTIFACTS_DIR: dir,
    INPUTS_CLASSES: join(dir, "classes.json"),
    INPUTS_FOUND: JSON.stringify(found),
    INPUTS_CHECKED: JSON.stringify(checked),
  };
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "pair-rows.ts")], { env });
  if (child.exitCode !== 0) throw new Error(child.stderr.toString());
  const out = JSON.parse(child.stdout.toString());
  expect(Object.keys(out)).toEqual(["path", "compare"]); // 育つ classes と notes を、出力に戻さない
  return { ...out, ...JSON.parse(readFileSync(out.path, "utf8")) };
}

test("照合に残った抜き書きだけを出どころにし、出どころが残った行は web、残らない行は knowledge にする", () => {
  const [c1] = run().classes;
  expect(c1.rows.map((r: { id: string; basis: string; sources: { url: string }[] }) => [r.id, r.basis, r.sources.map((s) => s.url)])).toEqual([
    ["R1", "web", ["https://a.example.org/1"]],
    ["R2", "knowledge", []],
  ]);
});

test("探す役が答えなかった種類は、訳を付けて比べに渡さず、依存と製品の行が無いことと、抜き書きに無い出どころの id を notes に残す", () => {
  const out = run();
  expect(out.classes[1].missing).toBe("the searcher returned nothing for this class");
  found.classes.push({ id: "c2", excerpts: [], rows: [] });
  expect(run().classes[1].missing).toBe("the searcher returned no row for this class");
  found.classes.pop();
  expect(out.compare.map((c: { id: string }) => c.id)).toEqual(["c1"]);
  expect(JSON.stringify(out.compare)).not.toContain("https://");
  expect(out.notes).toEqual(['c1/R2: sources ["x9"] name no excerpt', "c1: no row for the dependency hono"]);
});
