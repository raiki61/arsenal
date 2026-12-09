// 目ごとの出力を返すスクリプト（gather.ts）のテスト。受け取った物を、変えずに返すことだけを確かめる。
import { expect, test } from "bun:test";
import { join } from "node:path";

function gather(env: Record<string, string>) {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "gather.ts")], { env: { PATH: process.env.PATH ?? "", ...env } });
  return { code: child.exitCode, stdout: child.stdout.toString(), stderr: child.stderr.toString() };
}

test("with: の lenses を、字を変えずに返す", () => {
  const lenses = '{"review": {"status": "done", "reason": "", "scope": "s", "findings": []}, "security": {"status": "tool-not-called", "reason": "r", "scope": "", "findings": []}}\n';
  const r = gather({ INPUTS_LENSES: lenses });
  expect(r.code).toBe(0);
  expect(r.stdout).toBe(lenses);
});

test("lenses が渡されないと、失敗する", () => {
  const r = gather({});
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("gather: with: lenses was not passed.");
});
