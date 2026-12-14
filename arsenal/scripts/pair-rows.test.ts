// 比べる世の中のやり方を組むスクリプト（pair-rows.ts）のテスト。
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { placeOn } from "./pair-rows";

const classes = [
  { id: "c1", problem: "p1", field: "f1", deps: [{ name: "hono" }], members: [{ n: 1, proposed: "m", level: "line" }] },
  { id: "c2", problem: "p2", field: "f1", deps: [], members: [{ n: 2, proposed: "m", level: "line" }] },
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
  writeFileSync(join(dir, "maps.json"), JSON.stringify({ maps: [] }));
  const env = {
    PATH: process.env.PATH ?? "",
    ARTIFACTS_DIR: dir,
    INPUTS_CLASSES: join(dir, "classes.json"),
    INPUTS_FOUND: JSON.stringify(found),
    INPUTS_CHECKED: JSON.stringify(checked),
    INPUTS_MAPS: join(dir, "maps.json"),
    INPUTS_NAMES: JSON.stringify({ lines: [] }),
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

test("比べる AI に渡す種類にも、地図の控えが無い分野の訳を付ける", () => {
  const out = run();
  expect(out.compare[0].map).toEqual({ field: "f1", failed: "no map was made for this field" });
});

const lines = [
  { n: 1, where: "mechanism 1", text: "queues the messages and retries them" },
  { n: 2, where: "mechanism 2", text: "logs every retry" },
];
const placed = (wheres: string[], world: string, row: string) => ({ wheres, world, world_name: `w ${world}`, row, ours_column: "own", world_column: "product" });
const lacking = (world: string, row: string) => ({ world, name: `w ${world}`, row, column: "parts", reading: "gap", searched: [] });

test("置き場とこちらにだけある物は、根拠の一節の名が種類の仕組みの行の where と同じ物だけで、隣の無い物は、置き場と同じ行の物だけにする", () => {
  const result = { field: "f1", map: "/maps/f1.json", diff: "/maps/d1.json" };
  const diff = {
    placed: [placed(["mechanism 1", "docs/a.md"], "a", "the field"), placed(["mechanism 9"], "b", "the field"), placed(["mechanism 2"], "c", "below")],
    lacking: [lacking("d", "the field"), lacking("e", "above")],
    ours_only: [
      { ours: "o9", name: "only ours", wheres: ["mechanism 1"], row: "our row", alternative: { world: "f", name: "w f" } },
      { ours: "o8", name: "other", wheres: ["mechanism 2"], row: "our row", alternative: null },
    ],
  };
  const map = { items: [{ id: "d", name: "w d", condition: "when big", column: "unplaced", excerpts: [{ url: "https://e.example.org/d" }, { url: "https://e.example.org/d" }] }] };
  const read = <T>(path: string) => ({ "/maps/d1.json": diff, "/maps/f1.json": map })[path] as T;
  expect(placeOn("f1", result, [lines[0] as (typeof lines)[number]], read)).toEqual({
    field: "f1",
    map: "/maps/f1.json",
    placed: [{ n: 1, world: "a", world_name: "w a", row: "the field", world_column: "product", ours_column: "own" }],
    // 世界の項目は、地図のファイルの項目から、書き方、作る側の種類、出どころを付ける。地図に無い項目は、名前だけを書き方にする。
    alone: [{ n: 1, name: "only ours", row: "our row", alternative: { world: "f", name: "w f", kind: "product", practice: "w f", sources: [] } }],
    nearby: [{ world: "d", name: "w d", kind: "standard", practice: "w d (when big)", sources: ["https://e.example.org/d"], row: "the field", column: "parts", reading: "gap" }],
  });
  expect(placeOn("f1", result, [], read).placed).toEqual([]);
  expect(placeOn("f1", result, [], read).nearby).toEqual([]);
});

test("地図の控えが無い分野は、置き場の代わりに訳を付ける", () => {
  expect(placeOn("f1", undefined, lines, () => expect.unreachable())).toEqual({ field: "f1", failed: "no map was made for this field" });
});
