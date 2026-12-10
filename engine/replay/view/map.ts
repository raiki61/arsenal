// 実行の再生のページの、図の部品。図のデータを受けて SVG を描き、ステップごとの状態を当て、出力が線を渡る札を動かす。ブラウザの中で動く。
// 描く元は、流れの図が名前の箱の大きさで並べ直した配置（Figure の compact）。箱は白い地に名前、その下の行に経過の時間（待っている間は届いた入力の数）、左上に状態の点（オーナーが試作を見て決めた見た目）。
// 置き場を知らない: 作った SVG を返し、どこに置くか、何倍で描くか、置いた所の中をどう送るかは、使う側が決める。描く元を替えるときは、このファイル（と、図の決まりの MAP_STYLE）だけを直す。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import type { Compact } from "../../figure/figure";
import { DEFS, FONT, NAMEBOX, type Point, path } from "../../figure/look";
import type { Mode } from "./state";

// 図の CSS。ページの CSS の、図の決まりの所に入る。
export const MAP_STYLE = [
  ".edge{fill:none;stroke:#cbd5e1;stroke-width:1.25}",
  // 名前の箱: 流れの図のカードと同じ白い地と影。状態は左上の点の色で出す（済みは緑、動いているのは藍、失敗は赤、待ちは灰）。待ちと飛ばしは、地を図の地の色にして字を薄くする
  ".box{cursor:pointer}",
  ".box rect{fill:#fff;filter:url(#lift)}",
  ".box circle{fill:#cbd5e1}",
  ".box.done circle{fill:var(--ok)}",
  ".box.run circle{fill:var(--accent)}",
  ".box.fail circle{fill:#dc2626}",
  ".box.wait rect,.box.skip rect{fill:var(--bg)}",
  ".box .nm{font-weight:600;fill:var(--strong);text-anchor:middle}",
  ".box.wait .nm,.box.skip .nm{fill:var(--muted)}",
  ".box .sub{font-size:10px;font-weight:600;fill:var(--muted);text-anchor:middle;font-variant-numeric:tabular-nums}",
  ".box.run .sub{fill:#4338ca}",
  ".box.hot rect{stroke:#a5b4fc;stroke-width:2}",
  ".box.sel rect{stroke:var(--accent);stroke-width:1.5}",
  // 出力が線を渡る札
  ".flight rect{fill:var(--ok)}",
  ".flight text{fill:#fff;font-size:12px;font-weight:700;text-anchor:middle}",
];

// 箱 1 つに当てる状態。sel は見せているステップ、hot はマウスが乗ったステップ、badge は名前の下の行の字（済んだ箱では出さない）、note は、マウスを乗せたときの説明で、名前の次の行に出す字（無ければ空）
export type Look = { mode: Mode; sel: boolean; hot: boolean; badge: string; note: string };

const shape = (name: string, attrs: Record<string, string | number>, parent?: Element) => {
  const n = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  parent?.append(n);
  return n;
};
const length = (points: Point[]) => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - (points[i]?.x ?? 0), p.y - (points[i]?.y ?? 0)), 0);
const along = (points: Point[], d: number): Point => {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1] ?? { x: 0, y: 0 }, points[i] ?? { x: 0, y: 0 }];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (d <= seg) return { x: a.x + ((b.x - a.x) * d) / Math.max(seg, 1e-9), y: a.y + ((b.y - a.y) * d) / Math.max(seg, 1e-9) };
    d -= seg;
  }
  return points.at(-1) ?? { x: 0, y: 0 };
};

// 図を描く。box は、ステップの id から、その箱（押す、マウスを乗せる、欄の中へ送るのに使う）。flightMs は、札が線を渡る時間（1×）。w と h は、1 倍の図の大きさ
export function map(figure: Compact, flightMs: number) {
  const { w, h, boxes, edges } = figure;
  const mid = (b: { x: number; w: number }) => b.x + b.w / 2;
  const svg = shape("svg", { id: "map", viewBox: `0 0 ${w} ${h}`, width: w, height: h, "font-family": FONT }) as SVGSVGElement;
  shape("defs", {}, svg).innerHTML = DEFS;
  for (const e of edges) shape("path", { class: "edge", d: path(e.points), "marker-end": "url(#ar)" }, svg);
  const drawn = new Map<string, { g: SVGGElement; title: Element; sub: Element }>();
  for (const b of boxes) {
    const g = shape("g", { class: "box wait", "data-step": b.id }, svg) as SVGGElement;
    const title = shape("title", {}, g);
    title.textContent = b.id;
    shape("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: 8 }, g);
    shape("circle", { cx: b.x + 9, cy: b.y + 9, r: 3.5 }, g);
    shape("text", { class: "nm", x: mid(b), y: b.y + 18, "font-size": NAMEBOX.px }, g).textContent = b.id;
    drawn.set(b.id, { g, title, sub: shape("text", { class: "sub", x: mid(b), y: b.y + 33 }, g) });
  }
  const flying = shape("g", { id: "flights" }, svg);
  let flights: { c: SVGGElement; points: Point[]; len: number; p: number }[] = [];
  return {
    svg,
    w,
    h,
    box: (id: string) => drawn.get(id)?.g,
    // 図を z 倍の大きさで描く。箱と線は、同じ配置を同じ倍率で描く（SVG の大きさだけを変え、中の座標は変えない）
    zoom(z: number) {
      svg.setAttribute("width", String(w * z));
      svg.setAttribute("height", String(h * z));
    },
    // 箱に状態を当てる
    paint(id: string, look: Look) {
      const at = drawn.get(id);
      if (at === undefined) return;
      at.g.setAttribute("class", `box ${look.mode}${look.sel ? " sel" : ""}${look.hot ? " hot" : ""}`);
      at.sub.textContent = look.mode === "done" ? "" : look.badge;
      at.title.textContent = look.note === "" ? id : `${id}\n${look.note}`;
    },
    // 出力が、線の上を from から to へ渡る札を出す（線の折れ目は、データから引く）。線が無ければ出さない
    fly(from: string, to: string) {
      const edge = edges.find((e) => e.from === from && e.to === to);
      if (edge === undefined) return;
      const c = shape("g", { class: "flight" }, flying) as SVGGElement;
      shape("rect", { x: -26, y: -10, width: 52, height: 20, rx: 10 }, c);
      shape("text", { y: 4 }, c).textContent = "output";
      flights.push({ c, points: edge.points, len: length(edge.points), p: 0 });
    },
    // 札を dt（実時間）× speed だけ進める。渡り終えた札は消す
    move(dt: number, speed: number) {
      flights = flights.filter((f) => {
        f.p += (dt * speed) / flightMs;
        if (f.p >= 1) {
          f.c.remove();
          return false;
        }
        const pt = along(f.points, f.len * f.p);
        f.c.setAttribute("transform", `translate(${pt.x},${pt.y})`);
        return true;
      });
    },
    // 札を全部消す（時刻を戻したとき）
    clear() {
      for (const f of flights) f.c.remove();
      flights = [];
    },
  };
}
