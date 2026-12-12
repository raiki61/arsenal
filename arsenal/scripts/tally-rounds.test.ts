// 回の集計（tally-rounds.ts）のテスト。
import { expect, test } from "bun:test";
import { join } from "node:path";

const finding = (place: string, weight: string, applied = true) => ({ path: "a.ts", place, weight, problem: "p", applied });
const round = (iteration: number, findings: ReturnType<typeof finding>[], options: { status?: string } = {}) => ({
  loop: [{ group: "rounds", iteration }],
  value: {
    status: options.status ?? "done",
    reason: options.status === undefined ? "" : "r",
    findings,
    fixed: [`f${iteration}`],
  },
});
function run(rounds: unknown, paths = "") {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "tally-rounds.ts")], { env: { PATH: process.env.PATH ?? "", INPUTS_ROUNDS: JSON.stringify(rounds), INPUTS_PATHS: paths } });
  const stdout = child.stdout.toString();
  return { code: child.exitCode, stdout, stderr: child.stderr.toString(), out: child.exitCode === 0 ? JSON.parse(stdout) : undefined };
}
const fails = (r: ReturnType<typeof run>, text: string) => {
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain(text);
  expect(r.stdout).toBe("");
};

test("回の順に並べ、重さの数と、指摘の全部を返す", () => {
  expect(run([round(2, [finding("edge", "trivial")]), round(1, [finding("core", "substantive")])]).out).toEqual({
    stopped: "trivial",
    left: [],
    rounds: [
      { round: 1, substantive: 1, trivial: 0, findings: [finding("core", "substantive")], fixed: ["f1"] },
      { round: 2, substantive: 0, trivial: 1, findings: [finding("edge", "trivial")], fixed: ["f2"] },
    ],
  });
});

test("最後の回に直した中心の実のある指摘があれば limit、中心のが直さずに残れば declined、実のある指摘が端だけなら edge とする", () => {
  expect(run([round(1, [finding("core", "substantive")])]).out.stopped).toBe("limit");
  const declined = run([round(1, [finding("core", "substantive", false), finding("edge", "substantive")])]).out;
  expect([declined.stopped, declined.left]).toEqual(["declined", [finding("core", "substantive", false)]]);
  const edge = run([round(1, [finding("edge", "substantive", false)])]).out;
  expect([edge.stopped, edge.left]).toEqual(["edge", [finding("edge", "substantive", false)]]);
});

test("再開で同じ回が 2 度記録されたら、後の記録を 1 件として数える", () => {
  const out = run([round(1, []), round(1, [finding("core", "substantive")]), round(2, [])]).out;
  expect(out.rounds.map((r: { round: number; substantive: number }) => [r.round, r.substantive])).toEqual([
    [1, 1],
    [2, 0],
  ]);
});

test("道具を呼べなかった回があるか、回が 1 つも無いか、回の番号が無ければ、失敗させる", () => {
  fails(
    run([round(1, [finding("core", "substantive")]), round(2, [], { status: "tool-not-called" })]),
    "tally-rounds: the simplify skill could not be called in round 2 (r). Fixes of all rounds stay in the working tree: f1; f2.",
  );
  fails(run([]), "tally-rounds: no round was recorded.");
  fails(run([{ ...round(1, []), loop: [] }]), "tally-rounds: a recorded output is not from a round of the loop.");
});

test("パスの指定があれば、その下のファイルへの端の指摘も中心に数えて、止まった訳を決める", () => {
  expect(run([round(1, [finding("edge", "substantive")])], "a.ts").out.stopped).toBe("limit");
  expect(run([round(1, [finding("edge", "substantive", false)])], "a.ts").out.stopped).toBe("declined");
  expect(run([round(1, [finding("edge", "substantive", false)])], "b.ts").out.stopped).toBe("edge");
});
