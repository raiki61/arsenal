// 再生のページの、時刻とステップの状態の計算（state.ts）のテスト。画面は、ブラウザを動かす道具を入れていないので見ない（page.test.ts と同じ訳）。
import { expect, test } from "bun:test";
import type { Step } from "../timeline";
import { badge, clockOf, followed, modeOf, note, PLAY, pace, type Run, stateText, toRun } from "./state";

const step = (over: Partial<Step> & { id: string }): Step => ({ deps: [], kind: "exec", state: "done", items: [], ...over });

test("記録の無い長い間は縮め、発言の所では読む時間を取り、縮めた時刻と実行の時刻を行き来できる", () => {
  const steps = [
    step({ id: "a", from: 0, to: 60000, items: [{ t: 60000, k: "out", text: "x" }] }),
    step({ id: "b", kind: "agent", from: 60000, to: 61000, items: [{ t: 61000, k: "say", text: "hi" }] }),
  ];
  const { VT, toV, toT, squeezed } = pace(steps, 61000);
  expect(toV(60000)).toBe(PLAY.maxGapMs); // 60 秒の間は、PLAY.maxGapMs に縮む
  expect(VT).toBe(PLAY.maxGapMs + 1000); // 最後の発言の読む時間は、その後に間が無いので足さない
  expect(toT(toV(60500))).toBe(60500);
  expect(squeezed).toEqual([{ at: (PLAY.maxGapMs / 2 / VT) * 100, ms: 60000 }]); // 20 秒より長い間にだけ、帯に印
});

test("ステップの状態は時刻で決まり、追っているときは動いている AI のステップを見せる", () => {
  const steps: Run[] = [
    step({ id: "a", from: 0, to: 1000, items: [{ t: 1000, k: "out", text: "x" }] }),
    step({ id: "b", deps: ["a"], kind: "agent", state: "failed", from: 1000, to: 3000 }),
    step({ id: "c", deps: ["a", "b"], state: "skipped", from: 3000 }),
  ].map(toRun);
  const at = (T: number) => {
    for (const n of steps) n.mode = modeOf(n, T);
    return steps.map((n) => n.mode);
  };
  const clock = clockOf(3000);
  const byId = new Map(steps.map((n) => [n.id, n]));
  const [a, b, c] = steps as [Run, Run, Run];
  expect(at(500)).toEqual(["run", "wait", "wait"]);
  expect([badge(c, 500, clock, byId), note(c, 500, byId), note(a, 500, byId)]).toEqual(["0/2", "Inputs arrived: 0 of 2", ""]); // 説明は、待っている箱にだけ
  expect(at(1500)).toEqual(["done", "run", "wait"]);
  expect([badge(c, 1500, clock, byId), badge(a, 1500, clock, byId)]).toEqual(["1/2", "1s"]); // a は出力を渡した。済んだ箱は、かかった時間
  expect(followed(steps, a)).toBe(b);
  expect(stateText(b, 1500, clock)).toBe("● 0.5s"); // 10 秒に満たない実行は、秒を小数 1 桁で
  expect(at(3000)).toEqual(["done", "fail", "skip"]);
  expect([badge(b, 3000, clock, byId), badge(c, 3000, clock, byId)]).toEqual(["✕", "skip"]);
  expect([stateText(b, 3000, clock), stateText(c, 3000, clock)]).toEqual(["✕ 2s", "skipped"]);
  expect(followed(steps, c)).toBe(c); // 待ちでなければ、見せているステップのまま
});
