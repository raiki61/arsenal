// できた世界のモデルを、分野と組にして返すスクリプト（pick-model.ts）のテスト。
import { expect, test } from "bun:test";
import { model } from "./pick-model";

test("最後の回の地図のパスを、分野と組にして返し、どちらかが無ければ失敗する", () => {
  expect(model("f", "/built.json")).toEqual({ field: "f", path: "/built.json" });
  expect(() => model("f", "")).toThrow('pick-model: no map was built for the field "f"');
  expect(() => model("", "/built.json")).toThrow("pick-model: no field was given");
});
