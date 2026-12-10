// 止めるかを決めるスクリプト（settle.ts）のテスト。
import { expect, test } from "bun:test";
import { join } from "node:path";

const finding = (place: string, weight: string) => ({ path: "a.ts", place, weight, problem: "p" });
const round = (...findings: ReturnType<typeof finding>[]) => ({ status: "done", reason: "", findings, fixed: [] });
function run(current: unknown, previous?: unknown) {
  const env = { PATH: process.env.PATH ?? "", INPUTS_CURRENT: JSON.stringify(current), INPUTS_PREVIOUS: previous === undefined ? "" : JSON.stringify(previous) };
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "settle.ts")], { env });
  return { code: child.exitCode, out: child.exitCode === 0 ? JSON.parse(child.stdout.toString()) : undefined };
}

test("指摘がささいな物だけ（0 件を含む）なら、trivial で止める", () => {
  expect(run(round(finding("core", "trivial"))).out).toEqual({ stop: true, why: "trivial" });
  expect(run(round()).out).toEqual({ stop: true, why: "trivial" });
});

test("前の回に中心の実のある指摘があり、この回の実のある指摘が端だけなら、edge で止める", () => {
  expect(run(round(finding("edge", "substantive")), round(finding("core", "substantive"))).out).toEqual({ stop: true, why: "edge" });
});

test("1 回目と、中心に実のある指摘が残る回と、前の回も端だけだった回は、止めない", () => {
  expect(run(round(finding("edge", "substantive"))).out).toEqual({ stop: false, why: "" });
  expect(run(round(finding("core", "substantive")), round(finding("core", "substantive"))).out).toEqual({ stop: false, why: "" });
  expect(run(round(finding("edge", "substantive")), round(finding("edge", "substantive"))).out).toEqual({ stop: false, why: "" });
});

test("道具を呼べなかった回は、失敗させる", () => {
  expect(run({ status: "tool-not-called", reason: "r", findings: [], fixed: [] }).code).not.toBe(0);
});
