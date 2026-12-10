// 流れの図の描く所（stage.ts）のテスト。描いた字の外へ出す値（カードの外形と、図の見える範囲）が、描いた字と合うことを見る。
import { expect, test } from "bun:test";
import { measure, outlineOf, type Stage, stageSvg, viewBox } from "./stage";

const script = { kind: "script" as const, id: "gather", script: "gather" };
const stage: Stage = {
  workflow: "w",
  w: 700,
  h: 400,
  frames: [],
  boxes: [
    { id: "gather", x: 10, y: 20, h: 90, face: script },
    { id: "(入力)", x: 10, y: 300, h: 32, face: { kind: "pill", label: "開始" } },
  ],
  edges: [],
};

test("カードの外形は、スクリプトのカードでは配置で伸ばされても伸ばさず、入口の札には無い。図の見える範囲は、描いた SVG の viewBox と同じ", () => {
  expect(outlineOf(script, 10, 20, 90)).toEqual({ x: 10, y: 20, width: measure(script).w, height: measure(script).h, rx: 14 });
  expect(outlineOf({ kind: "pill", label: "開始" }, 0, 0, 32)).toBeUndefined();
  const v = viewBox(stage);
  expect(stageSvg(stage)).toContain(`viewBox="${v.x} ${v.y} ${v.w} ${v.h}"`);
});
