// 再生のページの、図の欄の見え方の計算（zoom.ts）のテスト。
import { expect, test } from "bun:test";
import { FAR, fitView, pillPlace, tagPlace, zoomAt } from "./zoom";

test("全体が入る値は、図の周りを空けて欄に収め、横は真ん中に置き、欄の高さを図の高さまで縮める。欄の大きさが決まる前は決めない", () => {
  expect(fitView({ w: 524, h: 1000 }, 1000, 400)).toEqual({ view: { k: 0.5, ox: 12, oy: 12 }, height: 224 });
  expect(fitView({ w: 2000, h: 2000 }, 100, 100)?.view.k).toBe(1.4); // 小さい図は、1.4 倍より大きくしない
  expect(fitView({ w: 40, h: 800 }, 100, 100)).toBeUndefined();
});

test("ホイールの拡大と縮小は、指した所を動かさない", () => {
  const before = { k: 1, ox: 0, oy: 0 };
  const after = zoomAt(before, 100, 50, -250);
  expect(after.k).toBeCloseTo(Math.E);
  // 指した所（欄の 100, 50）にあった図の点は、拡大の後も同じ所にある
  expect((100 - after.ox) / after.k).toBeCloseTo((100 - before.ox) / before.k);
  expect((50 - after.oy) / after.k).toBeCloseTo((50 - before.oy) / before.k);
});

test("名前の札は、画面の上の箱が広ければ箱の大きさに、狭いか点だけの図なら箱の真ん中に置く", () => {
  const box = { x: 100, y: 40, width: 200, height: 60 };
  expect(tagPlace(box, { k: 0.5, ox: 10, oy: 20 }, false)).toEqual({ fill: true, css: "left:60px;top:40px;width:100px;height:30px" });
  expect(tagPlace(box, { k: 0.25, ox: 10, oy: 20 }, false)).toEqual({ fill: false, css: "left:60px;top:37.5px" });
  expect(tagPlace(box, { k: 0.5, ox: 10, oy: 20 }, true).fill).toBe(false);
  expect(FAR).toBeGreaterThan(0.25);
});

test("右上の札は、縮めても読める大きさに保ち、カードの右上の角に掛ける", () => {
  const box = { x: 0, y: 100, width: 400, height: 200 };
  expect(pillPlace(box, "run", 1)).toEqual({ w: 50, transform: "translate(346,89) scale(1)" });
  expect(pillPlace(box, "wait", 0.5)).toEqual({ w: 30, transform: "translate(348,82.4) scale(1.6)" }); // 0.5 倍では、1.6 倍の大きさにする
});
