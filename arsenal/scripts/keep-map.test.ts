// 分野の地図の 1 回分を控えに足すスクリプト（keep-map.ts）のテスト。
import { expect, test } from "bun:test";
import { keep } from "./keep-map";

const kept = (field: string) => ({ field, map: `/${field}/map.json`, diff: `/${field}/diff.json`, unstated: [] });

test("前の回までの控えに足し、全部の分野ができたら止める", () => {
  expect(keep([], kept("a"), ["a", "b"])).toEqual({ maps: [kept("a")], done: false, round: 1 });
  expect(keep([kept("a")], kept("b"), ["a", "b"])).toEqual({ maps: [kept("a"), kept("b")], done: true, round: 2 });
});
