// 前の実行の地図の控えから、地図のある分野の文を返すスクリプト（known-fields.ts）のテスト。
import { expect, test } from "bun:test";
import { known } from "./known-fields";

const file = { maps: [{ field: "f1", map: "/m1.json" }] };
test("渡されなければ空を返し、渡されたら地図のある分野の文を返す", () => {
  expect(
    known(
      "",
      () => expect.unreachable(),
      () => expect.unreachable(),
    ),
  ).toEqual({ fields: [], maps: [] });
  expect(
    known(
      "/maps.json",
      () => file,
      () => true,
    ),
  ).toEqual({ fields: ["f1"], maps: file.maps });
});
test("控えか、控えが指す地図のファイルが無ければ、失敗する", () => {
  expect(() =>
    known(
      "/maps.json",
      () => file,
      () => false,
    ),
  ).toThrow("the file of maps does not exist");
  expect(() =>
    known(
      "/maps.json",
      () => file,
      (path) => path === "/maps.json",
    ),
  ).toThrow('the map of the field "f1" does not exist');
  expect(() =>
    known(
      "/maps.json",
      () => ({}),
      () => true,
    ),
  ).toThrow("has no maps");
});
