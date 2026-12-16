// 目 2 つの出力を 1 つにまとめるスクリプト（pair-lenses.ts）のテスト。テストはスクリプトの隣に置く（方式設計書の「置き場と依存の向き」）。
import { expect, test } from "bun:test";
import { join } from "node:path";

function run(docs: string, firstRead: string) {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "pair-lenses.ts")], { env: { PATH: process.env.PATH ?? "", INPUTS_DOCS: docs, INPUTS_FIRST_READ: firstRead } });
  return { code: child.exitCode, out: child.stdout.toString(), stderr: child.stderr.toString() };
}

test("2 つの目の出力を、中身を変えずに欄に入れて返す", () => {
  const docs = { status: "done", reason: "", scope: "s", findings: [{ path: "a.md", problem: "p", reason: "r" }] };
  const firstRead = { status: "not-applicable", reason: "x", scope: "t", findings: [] };
  const r = run(JSON.stringify(docs), JSON.stringify(firstRead));
  expect(r.code).toBe(0);
  expect(JSON.parse(r.out)).toEqual({ docs, first_read: firstRead });
});

test("どちらかが JSON でなければ、失敗する", () => {
  const r = run("{}", "");
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("pair-lenses: INPUTS_FIRST_READ is not JSON");
});
