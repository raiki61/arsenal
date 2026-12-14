// 流れの図の描く所（stage.ts）のテスト。描いた字の外へ出す値（カードの外形と、図の見える範囲）と、図の上に重ねる物が引く目印が、描いた字と合うことを見る。
import { expect, test } from "bun:test";
import { measure, outlineOf, type Stage, stageSvg, viewBox } from "./stage";

const script = { kind: "script" as const, id: "gather", line: "script: gather", icon: "{ }", gate: [] };
const stage: Stage = {
  workflow: "w",
  w: 700,
  h: 400,
  frames: [],
  boxes: [
    { id: "gather", x: 10, y: 20, h: 90, face: script },
    { id: "(start)", x: 10, y: 300, h: 32, face: { kind: "pill", label: "start" } },
  ],
  edges: [
    {
      from: "(start)",
      to: "gather",
      points: [
        { x: 40, y: 300 },
        { x: 40, y: 110 },
      ],
    },
  ],
};

const step = { kind: "step" as const, id: "look", step: "step-a", gate: [], groups: [], model: "m", detail: "", tools: [] };
test("カードの外形は、描いたカードの枠と同じで、スクリプトのカードでは配置で伸ばされても伸ばさず、ステップのカードでは伸ばし、入口の札には無い。図の見える範囲は、描いた SVG の viewBox と同じ", () => {
  const drawn = (face: Stage["boxes"][number]["face"], h: number) => {
    const o = outlineOf(face, 10, 20, h);
    expect(o).toBeDefined();
    expect(stageSvg({ ...stage, boxes: [{ id: "x", x: 10, y: 20, h, face }], edges: [] })).toContain(
      `<rect class="card" x="${o?.x}" y="${o?.y}" width="${o?.width}" height="${o?.height}" rx="${o?.rx}"`,
    );
    return o;
  };
  expect(drawn(script, 90)?.height).toBeLessThan(90);
  // 条件の行があれば、その分だけ高くなり、描いたカードの枠も同じ高さになる
  const gated = { ...script, gate: ["when: $a.output.b == 'true'"] };
  expect(drawn(gated, 90)?.height).toBe(measure(gated).h);
  expect(measure(gated).h).toBeGreaterThan(measure(script).h);
  const gatedStep = { ...step, gate: ["when: $a.output.b == 'true'"] };
  expect(measure(gatedStep).h).toBeGreaterThan(measure(step).h);
  expect(stageSvg({ ...stage, boxes: [{ id: "x", x: 10, y: 20, h: 200, face: gated }], edges: [] })).toContain("when: $a.output.b == 'true'");
  expect(drawn(step, measure(step).h + 40)?.height).toBe(measure(step).h + 40);
  expect(outlineOf({ kind: "pill", label: "start" }, 0, 0, 32)).toBeUndefined();
  const v = viewBox(stage);
  expect(stageSvg(stage)).toContain(`viewBox="${v.x} ${v.y} ${v.w} ${v.h}"`);
});

test("HTML 版の図の本体では、箱ごとに data-node の目印が、線ごとに data-from と data-to の目印が付く", () => {
  const svg = stageSvg(stage);
  for (const box of stage.boxes) expect(svg).toContain(`<g data-node="${box.id}">`);
  for (const edge of stage.edges) expect(svg).toContain(`class="edge" data-from="${edge.from}" data-to="${edge.to}"`);
});
