// 文をファイルに書くスクリプト（save-text.ts）のテスト。テストはスクリプトの隣に置く（方式設計書の「置き場と依存の向き」）。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "save-text-"));
});
afterEach(() => rmSync(dir, { recursive: true }));
const run = (name: string, text: string) =>
  Bun.spawnSync([process.execPath, join(import.meta.dir, "save-text.ts")], { env: { PATH: process.env.PATH ?? "", INPUTS_NAME: name, INPUTS_TEXT: text, ARTIFACTS_DIR: dir } });

test("文を字のまま書き、パスを返す。フォルダの外を指す名前は断る", () => {
  const ok = run("a.json", '{"x": "$HOME"}\n');
  expect(ok.exitCode).toBe(0);
  const { path } = JSON.parse(ok.stdout.toString());
  expect(readFileSync(path, "utf8")).toBe('{"x": "$HOME"}\n');
  expect(run("../a", "x").stderr.toString()).toContain("INPUTS_NAME must be");
});
