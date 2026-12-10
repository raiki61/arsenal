// 回の集計（tally-rounds.ts）のテスト。
import { expect, test } from "bun:test";
import { join } from "node:path";

const finding = (place: string, weight: string) => ({ path: "a.ts", place, weight, problem: "p" });
const round = (iteration: number, findings: ReturnType<typeof finding>[], status = "done") => ({
  loop: [{ group: "rounds", iteration }],
  value: { status, reason: status === "done" ? "" : "r", findings, core_substantive: findings.filter((f) => f.place === "core" && f.weight === "substantive").length, fixed: [`f${iteration}`] },
});
function run(rounds: unknown) {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "tally-rounds.ts")], { env: { PATH: process.env.PATH ?? "", INPUTS_ROUNDS: JSON.stringify(rounds) } });
  return { code: child.exitCode, out: child.exitCode === 0 ? JSON.parse(child.stdout.toString()) : undefined };
}

test("回の順に並べ、重さの数と、指摘ごとの場所を返す", () => {
  expect(run([round(2, [finding("edge", "trivial")]), round(1, [finding("core", "substantive")])]).out).toEqual({
    stopped: "trivial",
    rounds: [
      { round: 1, substantive: 1, trivial: 0, core_substantive: 1, findings: [{ path: "a.ts", place: "core", weight: "substantive" }], fixed: ["f1"] },
      { round: 2, substantive: 0, trivial: 1, core_substantive: 0, findings: [{ path: "a.ts", place: "edge", weight: "trivial" }], fixed: ["f2"] },
    ],
  });
});

test("最後の回の実のある指摘が端だけなら edge、中心に残れば limit とする", () => {
  expect(run([round(1, [finding("edge", "substantive")])]).out.stopped).toBe("edge");
  expect(run([round(1, [finding("core", "substantive")])]).out.stopped).toBe("limit");
});

test("再開で同じ回が 2 度記録されても、1 件に数える", () => {
  expect(run([round(1, []), round(1, [])]).out.rounds).toHaveLength(1);
});

test("道具を呼べなかった回があるか、回が 1 つも無ければ、失敗させる", () => {
  expect(run([round(1, [], "tool-not-called")]).code).not.toBe(0);
  expect(run([]).code).not.toBe(0);
});
