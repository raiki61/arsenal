// 再生のページの、図の欄の見え方の計算（zoom.ts）のテスト。全体が入る値と拡大と縮小の計算のテストは、部品の側（engine/figure/panzoom.test.ts）にある。
import { expect, test } from "bun:test";
import { mapRoom, pillPlace, tagPlace } from "./zoom";

test("図の欄の高さは、一覧の残りを使い、一覧が長くても 440 を、低い窓では左の欄の半分を残す", () => {
  expect([mapRoom(900, 200), mapRoom(900, 1000), mapRoom(500, 1000)]).toEqual([686, 440, 250]);
});

test("名前の札は、画面の上の箱が広ければ箱の大きさに、狭いか点だけの図なら箱の真ん中に置く", () => {
  const box = { x: 100, y: 40, width: 200, height: 60, rx: 14 };
  expect(tagPlace(box, { k: 0.5, ox: 10, oy: 20 }, false)).toEqual({ fill: true, css: "left:60px;top:40px;width:100px;height:30px" });
  expect(tagPlace(box, { k: 0.25, ox: 10, oy: 20 }, false)).toEqual({ fill: false, css: "left:60px;top:37.5px" });
  expect(tagPlace(box, { k: 0.5, ox: 10, oy: 20 }, true).fill).toBe(false);
});

test("右上の札は、縮めても読める大きさに保ち、カードの右上の角に掛ける", () => {
  const box = { x: 0, y: 100, width: 400, height: 200, rx: 14 };
  expect(pillPlace(box, "run", 1)).toEqual({ w: 50, transform: "translate(346,89) scale(1)" });
  expect(pillPlace(box, "wait", 0.5)).toEqual({ w: 30, transform: "translate(348,82.4) scale(1.6)" }); // 0.5 倍では、1.6 倍の大きさにする
});
