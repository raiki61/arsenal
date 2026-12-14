// 分野ごとに世界のモデルを使う繰り返しの、この回の分野と地図を決めるスクリプト（pick-field.ts）のテスト。
import { expect, test } from "bun:test";
import { pick } from "./pick-field";

const built = [
  { field: "a", path: "/run/a.json" },
  { field: "b", path: "/run/b.json" },
];

test("前の回までに使った分野の数で、並びの次の分野を選ぶ。残りが無ければ失敗する", () => {
  expect(pick(["a", "b"], 0, [], built)).toEqual({ field: "a", round: 1, map: "/run/a.json" });
  expect(pick(["a", "b"], 1, [], built)).toEqual({ field: "b", round: 2, map: "/run/b.json" });
  expect(() => pick(["a", "b"], 2, [], built)).toThrow("pick-field: no field is left after 2 of 2");
});

test("渡された控えに、字まで同じ分野の地図があれば、作った地図より先に、そのパスを返す", () => {
  expect(pick(["a", "b"], 1, [{ field: "b", map: "/maps/b.json" }], built).map).toBe("/maps/b.json");
});

test("分野の地図が、渡された物にも作った物にも無ければ失敗する", () => {
  expect(() => pick(["a", "c"], 1, [], built)).toThrow('pick-field: no map was given and none was built for the field "c"');
});
