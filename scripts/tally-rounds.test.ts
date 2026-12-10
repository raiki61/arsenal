// 回の集計（tally-rounds.ts）のテスト。
import { expect, test } from "bun:test";
import { join } from "node:path";

const finding = (place: string, weight: string) => ({ path: "a.ts", place, weight, problem: "p", applied: true });
const round = (iteration: number, findings: ReturnType<typeof finding>[], options: { status?: string; core?: number } = {}) => ({
  loop: [{ group: "rounds", iteration }],
  value: {
    status: options.status ?? "done",
    reason: options.status === undefined ? "" : "r",
    findings,
    core_substantive: options.core ?? findings.filter((f) => f.place === "core" && f.weight === "substantive").length,
    fixed: [`f${iteration}`],
  },
});
function run(rounds: unknown) {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "tally-rounds.ts")], { env: { PATH: process.env.PATH ?? "", INPUTS_ROUNDS: JSON.stringify(rounds) } });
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
    rounds: [
      { round: 1, substantive: 1, trivial: 0, findings: [finding("core", "substantive")], fixed: ["f1"] },
      { round: 2, substantive: 0, trivial: 1, findings: [finding("edge", "trivial")], fixed: ["f2"] },
    ],
  });
});

test("最後の回の実のある指摘が端だけなら edge、中心に残れば limit とする", () => {
  expect(run([round(1, [finding("edge", "substantive")])]).out.stopped).toBe("edge");
  expect(run([round(1, [finding("core", "substantive")])]).out.stopped).toBe("limit");
});

test("再開で同じ回が 2 度記録されたら、後の記録を 1 件として数える", () => {
  const out = run([round(1, []), round(1, [finding("core", "substantive")]), round(2, [])]).out;
  expect(out.rounds.map((r: { round: number; substantive: number }) => [r.round, r.substantive])).toEqual([
    [1, 1],
    [2, 0],
  ]);
});

test("回が申告した中心の実のある指摘の数が、指摘と合わなければ、失敗させ、全部の回の直しを挙げる", () => {
  fails(
    run([round(1, [finding("core", "substantive")]), round(2, [finding("core", "substantive")], { core: 0 })]),
    "tally-rounds: round 2 reported 0 substantive findings on the core, but its findings have 1. Fixes of all rounds stay in the working tree: f1; f2.",
  );
});

test("中心の実のある指摘が 0 の回の後に回があるか、済んだ回が理由を持てば、失敗させる", () => {
  fails(run([round(1, []), round(2, [])]), "tally-rounds: round 1 had no substantive finding on the core, but the loop went on.");
  const odd = round(1, []);
  odd.value.reason = "x";
  fails(run([odd]), "tally-rounds: round 1 is done but gives a reason (x).");
});

test("道具を呼べなかった回があるか、回が 1 つも無いか、回の番号が無ければ、失敗させる", () => {
  fails(run([round(1, [], { status: "tool-not-called" })]), "tally-rounds: the simplify skill could not be called in round 1 (r).");
  fails(run([]), "tally-rounds: no round was recorded.");
  fails(run([{ ...round(1, []), loop: [] }]), "tally-rounds: a recorded output is not from a round of the loop.");
});
