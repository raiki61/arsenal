// その回に直した中心の実のある指摘を数えるスクリプト（count-core.ts）のテスト。
import { expect, test } from "bun:test";
import { join } from "node:path";

function run(findings: string) {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "count-core.ts")], { env: { PATH: process.env.PATH ?? "", INPUTS_FINDINGS: findings } });
  const stdout = child.stdout.toString();
  return { code: child.exitCode, stdout, stderr: child.stderr.toString() };
}

test("場所が core で重さが substantive で、直した物だけを数える", () => {
  const findings = [
    { place: "core", weight: "substantive", applied: true },
    { place: "core", weight: "substantive", applied: false },
    { place: "core", weight: "trivial", applied: true },
    { place: "edge", weight: "substantive", applied: true },
    { place: "core", weight: "substantive", applied: true },
  ];
  expect(JSON.parse(run(JSON.stringify(findings)).stdout)).toEqual({ count: 2 });
  expect(JSON.parse(run("[]").stdout)).toEqual({ count: 0 });
});

test("配列でなければ、失敗させる", () => {
  const r = run("");
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("count-core: findings must be a JSON array.");
  expect(r.stdout).toBe("");
});
