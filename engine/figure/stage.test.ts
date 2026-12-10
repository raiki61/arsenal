// 流れの図の描く所（stage.ts）のテスト。描いた字の外で使う値（カードの外形と、図の見える範囲）が、描いた字と合うことを見る。
import { expect, test } from "bun:test";
import { measure, outlineOf, type Stage, stageSvg, viewBox } from "./stage";

const step = {
  kind: "step" as const,
  id: "sample",
  step: "step-sample",
  groups: [{ title: "prompt", materials: [{ label: "知識", color: "#0ea5e9", deep: "#0369a1", name: "sample-part" }] }],
  model: "opus · effort high",
  detail: "@alias",
  tools: [{ label: "ツール", name: "Read" }],
};
const stage: Stage = {
  workflow: "w",
  w: 700,
  h: 400,
  frames: [],
  boxes: [
    { id: "gather", x: 10, y: 20, h: 90, face: { kind: "script", id: "gather", script: "gather" } }, // スクリプトのカードは、配置で伸ばされても伸ばさない
    { id: "sample", x: 300, y: 20, h: measure(step).h + 30, face: step, link: "step-sample" },
    { id: "(入力)", x: 10, y: 300, h: 32, face: { kind: "pill", label: "開始" } },
  ],
  edges: [],
};

// 図の上に状態を重ねる物（実行の再生のページ）は、カードの外形と図の大きさを、描いた SVG から読まずに、ここから引く
test("カードの外形と図の見える範囲は、描いた SVG の rect.card と viewBox と同じ", () => {
  const svg = stageSvg(stage);
  const drawn = [...svg.matchAll(/<rect class="card" x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)" rx="([^"]+)"/g)].map((m) => m.slice(1).map(Number));
  const wanted = stage.boxes.flatMap((box) => {
    const o = outlineOf(box.face, box.x, box.y, box.h);
    return o === undefined ? [] : [[o.x, o.y, o.width, o.height, o.rx]];
  });
  expect(drawn).toEqual(wanted);
  const v = viewBox(stage);
  expect(svg).toContain(`viewBox="${v.x} ${v.y} ${v.w} ${v.h}"`);
  expect(outlineOf(stage.boxes[2]?.face ?? step, 0, 0, 0)).toBeUndefined(); // 入口の札には外形が無い
});
