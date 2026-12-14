// 分野の地図を作る繰り返しの、この回の分野を決めるスクリプト（pick-field.ts）のテスト。
import { expect, test } from "bun:test";
import { pick } from "./pick-field";

test("前の回までに作った分野の数で、並びの次の分野を選ぶ。残りが無ければ失敗する", () => {
  expect(pick(["a", "b"], 0)).toEqual({ field: "a", round: 1 });
  expect(pick(["a", "b"], 1)).toEqual({ field: "b", round: 2 });
  expect(() => pick(["a", "b"], 2)).toThrow("pick-field: no field is left after 2 of 2");
});
