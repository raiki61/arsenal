// 前の実行が返した地図の束から、地図のある分野の文と、地図のファイルのパスを返すスクリプト（known-fields.ts）のテスト。
import { expect, test } from "bun:test";
import { known } from "./known-fields";

const model = { rows: [{ id: "r1", name: "the field" }], items: [] };
const file = { maps: [{ field: "f1", model }] };
const never = () => expect.unreachable();
test("渡されなければ空を返し、渡されたら、地図の中身を書き出して、分野の文とパスを返す", () => {
  expect(known("", never, never, never)).toEqual({ fields: [], maps: [] });
  const written: [string, object][] = [];
  const write = (name: string, m: object) => `/run/${written.push([name, m])}.json`;
  expect(
    known(
      "/maps.json",
      () => file,
      () => true,
      write,
    ),
  ).toEqual({ fields: ["f1"], maps: [{ field: "f1", map: "/run/1.json" }] });
  expect(written).toEqual([["1.json", model]]);
});
test("束が無いか、形が違えば、失敗する", () => {
  const run = (read: object, exists = true) =>
    known(
      "/maps.json",
      () => read,
      () => exists,
      never,
    );
  expect(() => run(file, false)).toThrow("the file of maps does not exist");
  expect(() => run({})).toThrow("has no maps");
  expect(() => run({ maps: [{ model }] })).toThrow("map 1 of the file of maps names no field");
  // 前の形（地図のファイルのパスを持つ控え）を渡したら、地図の中身が無いので失敗する
  expect(() => run({ maps: [{ field: "f1", map: "/m1.json" }] })).toThrow('the map of the field "f1" has no rows or items');
});
