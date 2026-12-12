// 差分が CI の定義を触ったかを返すスクリプト（find-ci.ts）のテスト。テストはスクリプトの隣に置く（方式設計書の「置き場と依存の向き」）。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "find-ci-"));
});
afterEach(() => rmSync(dir, { recursive: true }));

// 差分の 1 ファイル分。前か後が無いときは /dev/null を書く（git の差分の形）。
const part = (before: string, after: string): string =>
  [`diff --git a/${after} b/${after}`, `--- ${before === "" ? "/dev/null" : `a/${before}`}`, `+++ ${after === "" ? "/dev/null" : `b/${after}`}`, "@@ -0,0 +1 @@", "+x", ""].join("\n");

function run(diff: string | undefined) {
  const env: Record<string, string> = { PATH: process.env.PATH ?? "" };
  if (diff !== undefined) {
    writeFileSync(join(dir, "change.diff"), `This file is the change.\n\n${diff}`);
    env.INPUTS_DIFF_PATH = join(dir, "change.diff");
  }
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "find-ci.ts")], { env });
  return { code: child.exitCode, out: child.exitCode === 0 ? JSON.parse(child.stdout.toString()) : null, stderr: child.stderr.toString() };
}

test("CI の定義を足した、直した、消した、名前を替えたときは、触ったとして、そのパスを返す", () => {
  const diff = [
    part("", ".github/workflows/check.yml"),
    part(".gitlab-ci.yml", ".gitlab-ci.yml"),
    part("ci/Jenkinsfile", ""),
    part(".circleci/old.yml", ".circleci/config.yml"),
    part("src/a.ts", "src/a.ts"),
  ].join("");
  expect(run(diff).out).toEqual({ touched: true, paths: [".circleci/config.yml", ".circleci/old.yml", ".github/workflows/check.yml", ".gitlab-ci.yml", "ci/Jenkinsfile"] });
});

test("CI の定義を触っていなければ、触っていないとして返す", () => {
  // .github の下でも、CI の定義でない物（dependabot の設定）は数えない。
  expect(run([part("src/a.ts", "src/a.ts"), part("", ".github/dependabot.yml"), part("", "docs/workflows/check.yml")].join("")).out).toEqual({ touched: false, paths: [] });
});

test("差分のファイルを渡されなければ、失敗する", () => {
  const r = run(undefined);
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("find-ci: INPUTS_DIFF_PATH is not set.");
});
