import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const run = (names: string[], inputs: Record<string, unknown>) => {
  const artifacts = mkdtempSync(join(tmpdir(), "number-findings-"));
  const env = Object.fromEntries(Object.entries(inputs).map(([key, value]) => [key, JSON.stringify(value)]));
  return Bun.spawnSync([process.execPath, join(import.meta.dir, "number-findings.ts")], {
    env: { PATH: process.env.PATH ?? "", ARTIFACTS_DIR: artifacts, INPUTS_NAMES: JSON.stringify(names), ...env },
  });
};

test("目ごとの指摘に、目の名前と番号を付けて並べ、指摘のほかの欄を目ごとに返し、元の出力をファイルに書く", () => {
  const a = { status: "done", scope: "s", findings: [{ p: 1 }, { p: 2 }] };
  const b = { status: "not-run", scope: "nothing", findings: [{ p: 3 }] };
  const ok = run(["a", "first-read"], { INPUTS_A: a, INPUTS_FIRST_READ: b });
  const out = JSON.parse(ok.stdout.toString());
  expect(out.findings).toEqual([
    { lens: "a", index: 0, p: 1 },
    { lens: "a", index: 1, p: 2 },
    { lens: "first-read", index: 0, p: 3 },
  ]);
  expect(out.lenses).toEqual({ a: { status: "done", scope: "s" }, "first-read": { status: "not-run", scope: "nothing" } });
  expect(JSON.parse(readFileSync(out.path, "utf8"))).toEqual({ a, "first-read": b });
});

test("目が無いか、名前を挙げた目の出力が無いか、指摘の並びが無ければ、失敗する", () => {
  expect(run([], {}).exitCode).not.toBe(0);
  const missing = run(["a", "b"], { INPUTS_A: { findings: [] } });
  expect(missing.exitCode).not.toBe(0);
  expect(missing.stderr.toString()).toContain("INPUTS_B is not set");
  expect(run(["a"], { INPUTS_A: { status: "done" } }).exitCode).not.toBe(0);
});
