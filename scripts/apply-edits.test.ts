// 直しをファイルに当てるスクリプト（apply-edits.ts）のテスト。テストはスクリプトの隣に置く（方式設計書の「置き場と依存の向き」）。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let dir: string;
let file: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "apply-edits-"));
  file = join(dir, "page.html");
  writeFileSync(file, "<p class=a>one</p>\n<p class=b>two</p>\n");
});
afterEach(() => rmSync(dir, { recursive: true }));
const run = (edits: { key: string; old: string; new: string }[]) =>
  Bun.spawnSync([process.execPath, join(import.meta.dir, "apply-edits.ts")], { env: { PATH: process.env.PATH ?? "", INPUTS_FILE: file, INPUTS_EDITS: JSON.stringify({ edits, skipped: [] }) } });

test("直しを書いた順に当て、new の中の $ は字のまま書く", () => {
  const r = run([
    { key: "k1", old: "one", new: "$1 uno" },
    { key: "k2", old: "$1 uno", new: "eins" },
  ]);
  expect(r.exitCode).toBe(0);
  expect(readFileSync(file, "utf8")).toBe("<p class=a>eins</p>\n<p class=b>two</p>\n");
  expect(JSON.parse(r.stdout.toString()).applied).toHaveLength(2);
});

test("old が 1 回でない直しが 1 つでもあれば、どれも書かずに失敗する", () => {
  const before = readFileSync(file, "utf8");
  for (const old of ["<p", "missing", ""]) {
    const r = run([
      { key: "ok", old: "one", new: "uno" },
      { key: "bad", old, new: "x" },
    ]);
    expect(r.exitCode).not.toBe(0);
    expect(r.stderr.toString()).toContain('"bad"');
    expect(readFileSync(file, "utf8")).toBe(before);
  }
});
