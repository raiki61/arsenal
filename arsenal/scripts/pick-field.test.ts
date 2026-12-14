// 分野の地図を作る繰り返しの、この回の分野を決めるスクリプト（pick-field.ts）のテスト。
import { expect, test } from "bun:test";
import { pick } from "./pick-field";

test("前の回までに作った分野の数で、並びの次の分野を選ぶ。残りが無ければ失敗する", () => {
  expect(pick(["a", "b"], 0)).toEqual({ field: "a", round: 1, map: "" });
  expect(pick(["a", "b"], 1)).toEqual({ field: "b", round: 2, map: "" });
  expect(() => pick(["a", "b"], 2)).toThrow("pick-field: no field is left after 2 of 2");
});

test("渡された控えに、字まで同じ分野の地図があれば、そのパスを返す（その回は地図を作り直さない）", () => {
  const given = [{ field: "b", map: "/maps/b.json" }];
  expect(pick(["a", "b"], 0, given).map).toBe("");
  expect(pick(["a", "b"], 1, given).map).toBe("/maps/b.json");
});
