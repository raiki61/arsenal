// 文書の目 3 つの出力を 1 つにまとめるスクリプト（bundle-lenses.ts）のテスト。テストはスクリプトの隣に置く（方式設計書の「置き場と依存の向き」）。
import { expect, test } from "bun:test";
import { join } from "node:path";

function run(docs: string, firstRead: string, conventions: string) {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "bundle-lenses.ts")], {
    env: { PATH: process.env.PATH ?? "", INPUTS_DOCS: docs, INPUTS_FIRST_READ: firstRead, INPUTS_CONVENTIONS: conventions },
  });
  return { code: child.exitCode, out: child.stdout.toString(), stderr: child.stderr.toString() };
}

test("3 つの目の出力を、中身を変えずに欄に入れて返す", () => {
  const docs = { status: "done", reason: "", scope: "s", findings: [{ path: "a.md", problem: "p", reason: "r" }] };
  const firstRead = { status: "not-applicable", reason: "x", scope: "t", findings: [] };
  const conventions = { status: "done", reason: "", scope: "u", findings: [{ path: "README.md", problem: "q", reason: "c" }] };
  const r = run(JSON.stringify(docs), JSON.stringify(firstRead), JSON.stringify(conventions));
  expect(r.code).toBe(0);
  expect(JSON.parse(r.out)).toEqual({ docs, first_read: firstRead, conventions });
});

test("どれかが JSON でなければ、失敗する", () => {
  const r = run("{}", "{}", "");
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("bundle-lenses: INPUTS_CONVENTIONS is not JSON");
});
