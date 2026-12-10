// ファイルを写すスクリプト（copy-file.ts）のテスト。テストはスクリプトの隣に置く（方式設計書の「置き場と依存の向き」）。
// 写す → 写しに直しを当てる流れを、2 つのスクリプトを続けて動かして確かめる。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let dir: string;
let page: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "copy-file-"));
  page = join(dir, "page.html");
  writeFileSync(page, "<p>one</p>\n");
});
afterEach(() => rmSync(dir, { recursive: true }));
const spawn = (script: string, env: Record<string, string>) => Bun.spawnSync([process.execPath, join(import.meta.dir, script)], { env: { PATH: process.env.PATH ?? "", ...env } });

test("元と同じ名前で ARTIFACTS_DIR/copy に写す。写しに当てた直しは、元のファイルを変えない", () => {
  const copied = spawn("copy-file.ts", { INPUTS_FILE: page, ARTIFACTS_DIR: join(dir, "artifacts") });
  expect(copied.exitCode).toBe(0);
  const { path } = JSON.parse(copied.stdout.toString());
  expect(path).toBe(join(dir, "artifacts", "copy", "page.html"));
  const edits = { edits: [{ key: "k", old: "one", new: "two" }], skipped: [] };
  expect(spawn("apply-edits.ts", { INPUTS_FILE: path, INPUTS_EDITS: JSON.stringify(edits) }).exitCode).toBe(0);
  expect(readFileSync(path, "utf8")).toBe("<p>two</p>\n");
  expect(readFileSync(page, "utf8")).toBe("<p>one</p>\n");
});

test("絶対パスでない元は断る", () => {
  expect(spawn("copy-file.ts", { INPUTS_FILE: "page.html", ARTIFACTS_DIR: dir }).stderr.toString()).toContain("INPUTS_FILE must be");
});
