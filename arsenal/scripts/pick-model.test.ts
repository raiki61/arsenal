// この回に使う世界のモデルを決めるスクリプト（pick-model.ts）のテスト。
import { expect, test } from "bun:test";
import { model } from "./pick-model";

test("渡された地図があればそれを、無ければ作った地図を使い、どちらも無ければ失敗する", () => {
  expect(model("/given.json", "")).toBe("/given.json");
  expect(model("", "/built.json")).toBe("/built.json");
  expect(() => model("", "")).toThrow("pick-model: no map was given and none was built");
});
