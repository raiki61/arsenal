// 目ごとの出力をまとめるスクリプト（scripts/gather.ts）のテスト。
// review-change の結果の形（findings の場所と、指摘の欄）は、呼び出し元が読むので、ここで固定する。
import { expect, test } from "bun:test";
import { join } from "node:path";

function gather(inputs: Record<string, unknown>) {
  const env: Record<string, string> = { PATH: process.env.PATH ?? "" };
  for (const [key, value] of Object.entries(inputs)) env[key] = JSON.stringify(value);
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "../scripts/gather.ts")], { env });
  return { code: child.exitCode, stdout: child.stdout.toString(), stderr: child.stderr.toString() };
}
const finding = { path: "src/a.ts", excerpt: "return b - a;", problem: "Wrong sign.", reason: "Subtracts in the wrong order." };

test("指摘は findings に、欄を変えずに、出した目の名前を足して並ぶ。目ごとの状態は eyes に並ぶ", () => {
  const r = gather({
    INPUTS_EYE_REVIEW: { findings: [finding] },
    INPUTS_EYE_SILENT_FAILURES: { status: "tool-not-called", reason: "Unknown skill.", scope: "nothing", findings: [] },
    INPUTS_OTHER: { findings: [finding] },
  });
  expect(r.code).toBe(0);
  expect(JSON.parse(r.stdout)).toEqual({
    findings: [{ eye: "review", ...finding }],
    eyes: [
      { eye: "review", status: "done", reason: "", scope: "" },
      { eye: "silent-failures", status: "tool-not-called", reason: "Unknown skill.", scope: "nothing" },
    ],
  });
});

test("目の出力が 1 つも無いと、失敗する", () => {
  const r = gather({});
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("gather: no eye output was passed");
});
