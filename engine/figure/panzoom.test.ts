// 図を欄の中で動かす部品（panzoom.ts）の、画面に触らない計算のテスト。
import { expect, test } from "bun:test";
import { fitView, wheelTo, zoomAt } from "./panzoom";

test("全体が入る値は、図の周りを空けて範囲に収め、横は真ん中に、縦は余りを above の割合で上に空けて置く。上限を超えて大きくしない。範囲の大きさが決まる前は決めない", () => {
  const top = { most: 1.4, margin: 12, above: 0 };
  expect(fitView({ x: 0, y: 0, w: 524, h: 1000 }, { w: 1000, h: 400 }, top)).toEqual({ k: 0.5, ox: 12, oy: 12 });
  expect(fitView({ x: 0, y: 0, w: 2000, h: 2000 }, { w: 100, h: 100 }, top)?.k).toBe(1.4); // 小さい図は、上限より大きくしない
  expect(fitView({ x: 0, y: 0, w: 40, h: 800 }, { w: 100, h: 100 }, top)).toBeUndefined();
  // 真ん中に置く範囲は、範囲の左上からの位置で返す
  expect(fitView({ x: 0, y: 90, w: 500, h: 600 }, { w: 1000, h: 400 }, { most: 1, margin: 0, above: 0.5 })).toEqual({ k: 0.5, ox: 0, oy: 90 + 200 });
  // 手の縮小の下限より小さくしないと入らない図も、全体を入れる
  expect(fitView({ x: 0, y: 0, w: 100, h: 100 }, { w: 100, h: 5000 }, { most: 1, margin: 0, above: 0.5 })).toEqual({ k: 0.02, ox: 49, oy: 0 });
});

test("拡大と縮小は、指した所を動かさず、倍率を下限と上限の間に収める", () => {
  const before = { k: 1, ox: 0, oy: 0 };
  const after = zoomAt(before, 100, 50, 2);
  expect(after.k).toBe(2);
  // 指した所（欄の 100, 50）にあった図の点は、拡大の後も同じ所にある
  expect((100 - after.ox) / after.k).toBeCloseTo((100 - before.ox) / before.k);
  expect((50 - after.oy) / after.k).toBeCloseTo((50 - before.oy) / before.k);
  expect([zoomAt(before, 0, 0, 100).k, zoomAt(before, 0, 0, 0.001).k]).toEqual([4, 0.1]);
  expect([zoomAt({ ...before, k: 0.05 }, 0, 0, 0.04).k, zoomAt({ ...before, k: 0.05 }, 0, 0, 0.06).k]).toEqual([0.05, 0.06]); // 下限より小さい全体の値からは、縮めても大きくならない
});

test("Ctrl 付きのホイールは、細かい動きには付いて行き、マウスの 1 刻みのような大きな動きでは、1 回に約 1.22 倍までしか変えない", () => {
  expect(wheelTo(1, -10)).toBeCloseTo(Math.exp(0.1));
  expect(wheelTo(1, -120)).toBeCloseTo(Math.exp(0.2));
  expect(wheelTo(1, 300)).toBeCloseTo(Math.exp(-0.2));
});
