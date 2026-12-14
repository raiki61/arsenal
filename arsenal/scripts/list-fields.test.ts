// 扱う分野と、地図を作る分野を決めるスクリプト（list-fields.ts）のテスト。
import { expect, test } from "bun:test";
import { LIMIT, list } from "./list-fields";

test("渡された地図のある分野は、扱うが作らない", () => {
  expect(list(["a", "b"], ["b"])).toEqual({ fields: ["a", "b"], build: ["a"] });
});

test("上限より後の分野は、扱わず、地図も作らない", () => {
  const fields = Array.from({ length: LIMIT + 2 }, (_, i) => `f${i}`);
  const out = list(fields, []);
  expect(out.fields).toEqual(fields.slice(0, LIMIT));
  expect(out.build).toEqual(fields.slice(0, LIMIT));
});
