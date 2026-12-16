// 目ごとの出力の対応表を 1 つの値にして返すスクリプト（bundle-lenses.ts）のテスト。テストはスクリプトの隣に置く（方式設計書の「置き場と依存の向き」）。
import { expect, test } from "bun:test";
import { join } from "node:path";

function run(lenses: string) {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "bundle-lenses.ts")], { env: { PATH: process.env.PATH ?? "", INPUTS_LENSES: lenses } });
  return { code: child.exitCode, out: child.stdout.toString(), stderr: child.stderr.toString() };
}

test("目ごとの出力を、中身を変えずに鍵の下に入れて返す", () => {
  const a = { status: "done", reason: "", scope: "s", findings: [{ path: "a.md", problem: "p", reason: "r" }] };
  const b = { status: "not-applicable", reason: "x", scope: "t", findings: [] };
  const r = run(JSON.stringify({ a, b }));
  expect(r.code).toBe(0);
  expect(JSON.parse(r.out)).toEqual({ a, b });
});

test("表が JSON でないか、空か、目の出力が物でなければ、失敗する", () => {
  for (const [input, message] of [
    ['{"a": ', "INPUTS_LENSES is not JSON"],
    ["{}", "INPUTS_LENSES is not a non-empty map"],
    ['{"a": {}, "b": "text"}', "the output of lens b is not a JSON object"],
  ]) {
    const r = run(input);
    expect(r.code).not.toBe(0);
    expect(r.stderr).toContain(`bundle-lenses: ${message}`);
  }
});
