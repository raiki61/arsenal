// 回の集計（tally-rounds.ts）のテスト。
import { expect, test } from "bun:test";
import { join } from "node:path";

const round = (iteration: number, weight: string) => ({
  loop: [{ group: "rounds", iteration }],
  value: { status: "done", reason: "", findings: [{ path: `f${iteration}.ts`, place: "core", weight, problem: "p" }], fixed: [`f${iteration}`] },
});
function run(rounds: unknown, why = "") {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "tally-rounds.ts")], { env: { PATH: process.env.PATH ?? "", INPUTS_ROUNDS: JSON.stringify(rounds), INPUTS_WHY: why } });
  return { code: child.exitCode, out: child.exitCode === 0 ? JSON.parse(child.stdout.toString()) : undefined };
}

test("回の順に並べ、重さの数と、指摘ごとの場所を返し、止まった訳をそのまま返す", () => {
  expect(run([round(2, "trivial"), round(1, "substantive")], "trivial").out).toEqual({
    stopped: "trivial",
    rounds: [
      { round: 1, substantive: 1, trivial: 0, findings: [{ path: "f1.ts", place: "core", weight: "substantive" }], fixed: ["f1"] },
      { round: 2, substantive: 0, trivial: 1, findings: [{ path: "f2.ts", place: "core", weight: "trivial" }], fixed: ["f2"] },
    ],
  });
});

test("止まった訳が空なら、上限（limit）とする", () => {
  expect(run([round(1, "substantive")]).out.stopped).toBe("limit");
});

test("再開で同じ回が 2 度記録されても、1 件に数える", () => {
  expect(run([round(1, "substantive"), round(1, "substantive"), round(2, "trivial")], "trivial").out.rounds).toHaveLength(2);
});

test("回が 1 つも無ければ、失敗させる", () => {
  expect(run([]).code).not.toBe(0);
});
