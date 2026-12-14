// 目的の文書を決めるスクリプト（pick-purpose.ts）のテスト。テストはスクリプトの隣に置く（方式設計書の「置き場と依存の向き」）。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let dir: string;
beforeEach(() => {
  // スクリプトは、作業ツリー（cwd）からの絶対パスを返す。macOS の一時のフォルダ（/var/...）はリンクで、cwd は先の実のパス（/private/var/...）になるので、実のパスで比べる（issue #218）。
  dir = realpathSync(mkdtempSync(join(tmpdir(), "pick-purpose-")));
  writeFileSync(join(dir, "README.md"), "# what this is for\n");
  writeFileSync(join(dir, "empty.md"), "\n");
  mkdirSync(join(dir, "folder"));
});
afterEach(() => rmSync(dir, { recursive: true }));

function run(given: string, fallback: string) {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "pick-purpose.ts")], { cwd: dir, env: { PATH: process.env.PATH ?? "", INPUTS_GIVEN: given, INPUTS_FALLBACK: fallback } });
  return { code: child.exitCode, path: child.exitCode === 0 ? (JSON.parse(child.stdout.toString()) as { path: string }).path : "", stderr: child.stderr.toString() };
}

test("渡された目的があれば、並びを見ずに、その絶対パスを返す", () => {
  writeFileSync(join(dir, "purpose.md"), "the purpose\n");
  expect(run("purpose.md", "README.md").path).toBe(join(dir, "purpose.md"));
});

test("渡された目的が読めなければ、並びに替えずに失敗する", () => {
  for (const given of ["missing.md", "empty.md", "folder"]) {
    const r = run(given, "README.md");
    expect(r.code).not.toBe(0);
    expect(r.stderr).toContain("pick-purpose: cannot read the purpose document ");
  }
});

test("渡されていなければ、並びのうち最初に読める文書を返し、読めない物は飛ばす", () => {
  expect(run("", "missing.md empty.md folder README.md").path).toBe(join(dir, "README.md"));
});

test("渡されず、並びのどれも読めなければ、空を返す", () => {
  expect(run("", "").path).toBe("");
  expect(run("", "missing.md empty.md").path).toBe("");
});
