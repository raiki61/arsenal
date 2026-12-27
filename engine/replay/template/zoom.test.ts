// 再生のページの、図の欄の見え方の計算（zoom.ts）のテスト。全体が入る値と拡大と縮小の計算のテストは、部品の側（engine/figure/panzoom.test.ts）にある。
import { expect, test } from "bun:test";
import { fitView } from "../../figure/panzoom";
import { FIT, inSight, mapRoom, pillPlace, readView, reveal, tagPlace } from "./zoom";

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

test("広げた図は、横の全体が入る倍率を 75% から 100% までに収め、頭から見せる。全体が入る値のほうが大きい小さな図は、その値のまま", () => {
  const room = { w: 1624, h: 800 };
  // 縦に長い細い図は 100% で横の真ん中、幅のある図は横が入る倍率、幅が入りきらない図は 75% で左端から
  expect(readView(room, { w: 800, h: 5000 }, undefined)).toEqual({ k: 1, ox: 412, oy: 12 });
  expect(readView(room, { w: 2000, h: 5000 }, undefined)).toEqual({ k: 0.8, ox: 12, oy: 12 });
  expect(readView(room, { w: 6000, h: 5000 }, undefined)).toEqual({ k: 0.75, ox: 12, oy: 12 });
  expect(readView(room, { w: 400, h: 400 }, undefined)).toEqual(fitView({ x: 0, y: 0, ...room }, { w: 400, h: 400 }, FIT));
  expect(readView({ w: 0, h: 0 }, { w: 400, h: 400 }, undefined)).toBeUndefined();
});

test("欄の外の箱は、欄の真ん中に寄せて見せ、図の端より外は見せない。見えている箱では動かさず、欄より高い箱は頭を合わせる", () => {
  const [room, size] = [
    { w: 1000, h: 800 },
    { w: 976, h: 5000 },
  ];
  const box = (y: number, height = 200) => ({ x: 100, y, width: 300, height, rx: 14 });
  const top = { k: 1, ox: 12, oy: 12 };
  expect([box(500), box(2000)].map((b) => inSight(top, room, b))).toEqual([true, false]);
  expect(reveal(top, room, size, box(500))).toBe(top);
  expect(reveal(top, room, size, box(2000))).toEqual({ k: 1, ox: 12, oy: -1700 });
  expect(reveal(top, room, size, box(4700))).toEqual({ k: 1, ox: 12, oy: 800 - 12 - 5000 }); // 図の下の端
  const tall = reveal(top, room, size, box(2000, 900));
  expect(tall).toEqual({ k: 1, ox: 12, oy: 12 - 2000 });
  expect(reveal(tall, room, size, box(2000, 900))).toBe(tall); // 同じ箱では、もう動かさない
  expect(readView(room, size, box(2000))).toEqual({ k: 1, ox: 12, oy: -1700 }); // 広げたときも、見せているステップの箱が見える
});
