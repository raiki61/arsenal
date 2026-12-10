// 回の集計（tally-rounds.ts）のテスト。
import { expect, test } from "bun:test";
import { join } from "node:path";

const round = (iteration: number, substantive: number, status = "done") => ({
  loop: [{ group: "rounds", iteration }],
  value: { status, reason: status === "done" ? "" : "r", substantive, trivial: 1, fixed: [`f${iteration}`] },
});
function run(rounds: unknown) {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "tally-rounds.ts")], { env: { PATH: process.env.PATH ?? "", INPUTS_ROUNDS: JSON.stringify(rounds) } });
  return { code: child.exitCode, out: child.exitCode === 0 ? JSON.parse(child.stdout.toString()) : undefined };
}

test("最後の回の実のある指摘が 0 なら、収まった（settled）とし、回の順に並べる", () => {
  const r = run([round(2, 0), round(1, 3)]);
  expect(r.out).toEqual({
    stopped: "settled",
    rounds: [
      { round: 1, substantive: 3, trivial: 1, fixed: ["f1"] },
      { round: 2, substantive: 0, trivial: 1, fixed: ["f2"] },
    ],
  });
});

test("最後の回にも実のある指摘が残れば、上限（limit）とする", () => {
  expect(run([round(1, 2), round(2, 1), round(3, 1)]).out.stopped).toBe("limit");
});

test("再開で同じ回が 2 度記録されても、1 件に数える", () => {
  expect(run([round(1, 2), round(1, 2), round(2, 0)]).out.rounds).toHaveLength(2);
});

test("道具を呼べなかった回があれば、失敗させる", () => {
  expect(run([round(1, 0, "tool-not-called")]).code).not.toBe(0);
});

test("回が 1 つも無ければ、失敗させる", () => {
  expect(run([]).code).not.toBe(0);
});
