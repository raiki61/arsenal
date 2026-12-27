// 流れの図の、描く所。組んだ図のデータ（Stage。箱ごとのカードの中身と位置、線の折れ目、呼んだワークフローの枠）を、SVG の字にする。
// ファイルも配置の道具も読まず、字を返すだけなので、ブラウザの中でも動く（図の上に物を重ねる側が、ページの中で図を描ける）。
// ここが持つのは、描き方（色、形、大きさ）だけである。カードの中身（名前、部品、モデル）は、組む側が決めて、Face に入れて渡す。
// 入れた日: 2026-12-10
// 外す条件: 組んだ図（Stage）を SVG にする物が要らなくなったとき（ここを読み込む物が無くなったとき）。
import { esc } from "./spans";

// 色の決まり。図と HTML で同じ物を使う。
export const INK = { strong: "#0f172a", body: "#334155", muted: "#64748b", faint: "#94a3b8", line: "#e2e8f0", soft: "#f1f5f9", accent: "#4f46e5", bg: "#f8fafc" }; // bg は、図の地の色
export const FONT = "Inter,'Noto Sans JP','Hiragino Sans',system-ui,sans-serif";
// 色（INK）と字体（FONT）を、CSS の変数（--strong などと --font）にした :root の宣言。図を HTML に入れるページが、SVG と同じ色と字体を CSS から引けるように入れる。
// --<名前>-rgb は、同じ色の成分（15, 23, 42 の形。透かす rgba() の中で使う）。
const rgb = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(", ");
export const ROOT = `:root{${Object.entries(INK)
  .map(([name, color]) => `--${name}:${color};--${name}-rgb:${rgb(color)}`)
  .join(";")};--font:${FONT}}`;
// 枠の色。呼んだワークフローの枠は藍、繰り返しの枠は橙。
const TONE = {
  workflow: { fill: "#eef2ff", stroke: "#c7d2fe", title: "#4338ca", sub: "#818cf8", body: "#4338ca" },
  loop: { fill: "#fff7ed", stroke: "#fdba74", title: "#c2410c", sub: "#fb923c", body: "#9a3412" },
};
const marker = (id: string, fill: string) => `<marker id="${id}" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0.5 L7,4 L0,7.5 z" fill="${fill}"/></marker>`; // 線の矢じり
// 線の矢じり（繰り返しの戻る矢印の物を含む）と、カードの影。図の本体が使うので、SVG 版にも HTML 版にも入れる。
export const DEFS =
  marker("ar", "#cbd5e1") +
  marker("ar-loop", TONE.loop.sub) +
  '<filter id="lift" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.07"/></filter>';
// 載せた箱の線の矢じり（LIT）は、HTML 版だけに入れる。
const LIT = marker("ar-on", INK.accent);
export const PAD = 28; // 図の本体の周りの余白
export const FRAME = { top: 48, side: 18 }; // 枠（呼んだワークフローか繰り返し）の、見出しと余白
const LOOP_LINE = 16; // 繰り返しの枠の、見出しの下に出す値の 1 行の高さ
export const loopTop = (lines: string[]) => FRAME.top + lines.length * LOOP_LINE; // 繰り返しの枠の、見出しと値の行の高さ

export type Point = { x: number; y: number };
// カード 1 枚の中身。pill は入口と返す物の札、script はスクリプトのノード（line は 2 行目の字）、step は取り込んだステップ（部品の並び、AI のモデル、渡す道具）。script と step の gate は、段が動くかを決める行（when: と trigger_rule: を YAML の値のまま。無ければ空）。
export type Face =
  | { kind: "pill"; label: string }
  | { kind: "script"; id: string; line: string; gate: string[] }
  | {
      kind: "step";
      id: string;
      step: string;
      gate: string[];
      groups: { title: string; materials: { label: string; color: string; deep: string; name: string }[] }[];
      model: string;
      detail: string;
      tools: { label: string; name: string }[];
    };
// 位置は、図の本体の左上を原点にした値。id は、ワークフローのノードの id を、それを囲む枠（呼んだワークフローか繰り返し）の id と / でつないだ物。入口の札と返す物の札の id は、START と RETURNS。
export const START = "(start)";
export const RETURNS = "(returns)";
// 箱か枠の id が、枠 frame の中か。id は、外の枠から順に / でつないだ物（例: a/b/c は、枠 a と、その中の枠 a/b の中）
export const inside = (id: string, frame: string) => id.startsWith(`${frame}/`);
// 箱か枠の id と、それを囲む枠の id（内から外へ）。枠の id は / で（入れ子なら <外の id>/<内の id>）、記録に出る名前は . でつなぐ
export function outward(id: string, by: "/" | "." = "/"): string[] {
  const parts = id.split(by);
  return parts.map((_, i) => parts.slice(0, parts.length - i).join(by));
}
// 枠の中身。呼んだワークフローの枠（workflow は、呼んだワークフローの名前）か、繰り返しの枠（loop は、見出しの下に出す YAML の値の行）。
export type Framed = { kind: "workflow"; workflow: string; each?: string; gate?: string[] } | { kind: "loop"; loop: string[] }; // each: fan_out の items（その並びの 1 つごとに、呼んだワークフローが 1 回ずつ動く）。gate: 呼ぶ段が動くかを決めるキーの行（key: value）
export type Frame = { id: string; x: number; y: number; w: number; h: number } & Framed;
export type Edge = { from: string; to: string; points: Point[] }; // 線 1 本。from と to は、箱か枠の id。points は、始めから終わりまでの折れ目
// 描く図。箱の h は配置で決まった高さ（同じ段で揃えて伸ばすと、カードの最小の高さより高い）。link は、HTML 版でカードを押すと開く文の名前。
export type Stage = { workflow: string; w: number; h: number; frames: Frame[]; boxes: { id: string; x: number; y: number; h: number; face: Face; link?: string }[]; edges: Edge[] };

// 線の折れ目を丸める。
function path(points: Point[]): string {
  const far = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y); // 線は縦か横なので、これが長さ
  return points
    .map((p, i) => {
      const prev = points[i - 1];
      const next = points[i + 1];
      if (prev === undefined) return `M${p.x} ${p.y}`;
      if (next === undefined) return `L${p.x} ${p.y}`;
      const r = Math.min(8, far(prev, p) / 2, far(p, next) / 2); // 短い区間では、行き過ぎて戻らないように丸みを小さくする
      return `L${p.x - Math.sign(p.x - prev.x) * r} ${p.y - Math.sign(p.y - prev.y) * r} Q${p.x} ${p.y} ${p.x + Math.sign(next.x - p.x) * r} ${p.y + Math.sign(next.y - p.y) * r}`;
    })
    .join(" ");
}
export const width = (body: string, px: number) => [...body].reduce((sum, c) => sum + (c.charCodeAt(0) > 255 ? px : px * 0.6), 0); // 字の幅の見積もり（全角は 1 字、半角は 0.6 字）
export const text = (x: number, y: number, body: string, attrs: string) => `<text x="${x}" y="${y}" ${attrs}>${esc(body)}</text>`;
const CARD = { rx: 14, script: 54, gate: 15 }; // カードの角の丸みと、スクリプトのカードの高さ（条件の行を除く）と、条件の行 1 つの高さ
// カードの条件の行（when: と trigger_rule: を YAML の値のまま）の、高さの計と、いちばん広い行の幅（左右の余白を含む）。
const gateH = (gate: string[]) => gate.length * CARD.gate;
const gateW = (gate: string[]) => Math.max(0, ...gate.map((line) => width(line, 10.5) + 32));
// YAML の値の行を、等幅の字で 1 行ずつ描く。繰り返しの枠の値の行と、カードの条件の行が使う。
const drawMonoLines = (lines: string[], x: number, y: number, step: number, fill: string) =>
  lines.map((line, i) => text(x, y + i * step, line, `font-size="10.5" fill="${fill}" font-family="ui-monospace,monospace"`)).join("");
const gateLines = (gate: string[], x: number, y: number) => drawMonoLines(gate, x, y, CARD.gate, INK.muted);
const chipWidth = (label: string, px = 10) => width(label, px) + 14;
const chip = (x: number, y: number, label: string, fill: string, color: string, px = 10, stroke?: string) => {
  const w = chipWidth(label, px);
  return `<rect x="${x}" y="${y}" width="${w}" height="18" rx="6" fill="${fill}"${stroke === undefined ? "" : ` stroke="${stroke}"`}/>${text(x + w / 2, y + 12.5, label, `text-anchor="middle" font-size="${px}" font-weight="600" fill="${color}"`)}`;
};

// ステップのカードの、中の寸法。col は、部品の名前を揃える左端（いちばん広い札の右）。box は、AI の箱の高さ（道具の行 1 つにつき 22、行があれば下の余白に 4 を足す）。
const stepLayout = (face: Extract<Face, { kind: "step" }>) => {
  const col = Math.max(0, ...face.groups.flatMap((group) => group.materials.map((m) => chipWidth(m.label))));
  const rows = face.groups.reduce((sum, group) => sum + 1 + group.materials.length, 0);
  const w = Math.max(
    280,
    width(face.id, 15) + width(face.step, 10) + 70,
    width(face.model, 12) + 80,
    width(face.detail, 10.5) + 50,
    gateW(face.gate),
    ...face.tools.map((tool) => chipWidth(tool.label, 9.5) + width(tool.name, 11) + 52),
    ...face.groups.flatMap((group) => group.materials.map((m) => width(m.name, 11.5) + col + 46)),
  );
  const box = 44 + (face.tools.length === 0 ? 0 : 4 + face.tools.length * 22);
  return { col, w, box, h: 52 + gateH(face.gate) + rows * 24 + 20 + box };
};
// カードの幅と、中身が入る最小の高さ。
export function measure(face: Face): { w: number; h: number } {
  if (face.kind === "pill") return { w: Math.max(96, width(face.label, 12.5) + 36), h: 32 };
  if (face.kind === "script") return { w: Math.max(180, width(face.id, 13) + 76, width(face.line, 11) + 76, gateW(face.gate)), h: CARD.script + gateH(face.gate) };
  const { w, h } = stepLayout(face);
  return { w, h };
}
// カードの外形（rect.card）。入口と返す物の札には無い。h は配置で決まった高さ（スクリプトのカードは伸ばさない）。
export function outlineOf(face: Face, x: number, y: number, h: number): Outline | undefined {
  if (face.kind === "pill") return undefined;
  const size = measure(face);
  return { x, y, width: size.w, height: face.kind === "script" ? size.h : h, rx: CARD.rx };
}
// カードの外形（図の座標）
export type Outline = { x: number; y: number; width: number; height: number; rx: number };
const outline = (o: Outline | undefined) =>
  o === undefined ? "" : `<rect class="card" x="${o.x}" y="${o.y}" width="${o.width}" height="${o.height}" rx="${o.rx}" fill="#fff" stroke="${INK.line}" filter="url(#lift)"/>`;

// カード 1 枚を描く。h は配置で決まった高さ（ステップのカードが伸ばされたら、AI の箱を下の端に置く）。
function drawFace(face: Face, x: number, y: number, h: number): string {
  if (face.kind === "pill") {
    const { w } = measure(face);
    return `<rect x="${x}" y="${y}" width="${w}" height="32" rx="16" fill="${INK.accent}"/>${text(x + w / 2, y + 20.5, face.label, 'text-anchor="middle" fill="#fff" font-size="12.5" font-weight="600"')}`;
  }
  if (face.kind === "script") {
    return (
      outline(outlineOf(face, x, y, h)) +
      `<rect x="${x + 14}" y="${y + 13}" width="28" height="28" rx="8" fill="${INK.soft}"/>` +
      text(x + 28, y + 31, "{ }", `text-anchor="middle" font-size="11" font-weight="700" fill="${INK.muted}"`) +
      text(x + 54, y + 24, face.id, `font-size="13" font-weight="700" fill="${INK.strong}"`) +
      text(x + 54, y + 41, face.line, `font-size="11" fill="${INK.muted}"`) +
      gateLines(face.gate, x + 16, y + CARD.script + 4)
    );
  }
  const { col, w, box } = stepLayout(face);
  const out = [
    outline(outlineOf(face, x, y, h)),
    text(x + 16, y + 28, face.id, `font-size="15" font-weight="700" fill="${INK.strong}"`),
    chip(x + w - 14 - chipWidth(face.step), y + 14, face.step, INK.soft, INK.body),
    `<line x1="${x + 16}" y1="${y + 44}" x2="${x + w - 16}" y2="${y + 44}" stroke="${INK.soft}"/>`,
  ];
  out.push(gateLines(face.gate, x + 16, y + 64));
  let top = y + 52 + gateH(face.gate);
  for (const group of face.groups) {
    out.push(text(x + 16, top + 13, group.title, `font-size="10.5" font-weight="600" letter-spacing="0.3" fill="${INK.muted}"`));
    top += 24;
    for (const m of group.materials) {
      out.push(chip(x + 16, top, m.label, `${m.color}1f`, m.deep), text(x + 24 + col, top + 13, m.name, `font-size="11.5" fill="${INK.body}"`));
      top += 24;
    }
  }
  top = y + h - 14 - box;
  out.push(`<rect x="${x + 12}" y="${top}" width="${w - 24}" height="${box}" rx="10" fill="#f5f3ff" stroke="#ede9fe"/>`);
  out.push(chip(x + 22, top + 8, "AI", "#7c3aed", "#fff", 9.5));
  out.push(text(x + 52, top + 20.5, face.model, 'font-size="12" font-weight="600" fill="#4c1d95"'));
  out.push(text(x + 22, top + 37, face.detail, `font-size="10.5" fill="${INK.muted}"`));
  face.tools.forEach((tool, i) => {
    const at = top + 44 + i * 22;
    // 道具の札は、部品の札（塗り）と見分けるために、白地に枠の形にする
    out.push(chip(x + 22, at, tool.label, "#fff", "#5b21b6", 9.5, "#ddd6fe"), text(x + 30 + chipWidth(tool.label, 9.5), at + 13, tool.name, `font-size="11" font-weight="500" fill="${INK.body}"`));
  });
  return out.join("");
}
// 枠の外形と見出し（見出しの字と、その下の id）。
type Tone = (typeof TONE)[keyof typeof TONE];
const outer = (f: Frame, title: string, tone: Tone) =>
  `<rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="18" fill="${tone.fill}" fill-opacity="0.6" stroke="${tone.stroke}" stroke-dasharray="5 5"/>` +
  text(f.x + FRAME.side, f.y + 22, title, `font-size="12" font-weight="700" fill="${tone.title}"`) +
  text(f.x + FRAME.side, f.y + 38, f.id, `font-size="10.5" fill="${tone.sub}"`);
// 枠 1 つ。繰り返しの枠は、見出しの下に YAML の値を 1 行ずつ出し、右の余白に、下から上へ戻る矢印を描く（中の段を、回ごとに頭からやり直す）。
function frame(f: Frame): string {
  if (f.kind === "workflow") return outer(f, `workflow: ${f.workflow}${f.each === undefined ? "" : ` (fan_out: ${f.each})`}${f.gate === undefined ? "" : ` (${f.gate.join(", ")})`}`, TONE.workflow);
  const right = f.x + f.w - 8;
  const [top, bottom] = [f.y + loopTop(f.loop) + 6, f.y + f.h - 14];
  return (
    outer(f, "loop_group", TONE.loop) +
    drawMonoLines(f.loop, f.x + FRAME.side, f.y + FRAME.top + 8, LOOP_LINE, TONE.loop.body) +
    `<path d="M${right - 10} ${bottom} H${right} V${top} H${right - 10}" fill="none" stroke="${TONE.loop.sub}" stroke-width="1.5" marker-end="url(#ar-loop)"/>`
  );
}

// 図の本体（枠、線、カード）の字。位置は Stage の値のまま描く。
// SVG 版は静的な図なので、カードを押せる形と、載せた箱の線を濃くするための目印（箱の data-node、線の class と data-from・data-to）を付けるのは、HTML 版（linked）だけ。
// data-node は、箱の id（ページの中のスクリプトが、載せた箱の線を探すのに使う）。カードを包む a の href は、押すと開く文の名前。
export function body(stage: Stage, linked: boolean): string {
  // カードを、見た目の順（上の段から、段の中は左から）に並べる。Tab で選ぶ順と、開いた文から隣へ移る順になる。上端が 40 より近い物は、同じ段と見る。
  const boxes = [...stage.boxes].sort((a, b) => (Math.abs(a.y - b.y) > 40 ? a.y - b.y : a.x - b.x));
  const mark = (id: string, svg: string) => (linked ? `<g data-node="${esc(id)}">${svg}</g>` : svg);
  return [
    ...stage.frames.map((f) => mark(f.id, frame(f))),
    ...stage.edges.map(
      (line) =>
        `<path d="${path(line.points)}"${linked ? ` class="edge" data-from="${esc(line.from)}" data-to="${esc(line.to)}"` : ""} fill="none" stroke="#cbd5e1" stroke-width="1.25" marker-end="url(#ar)"/>`,
    ),
    ...boxes.map((box) => {
      const svg = mark(box.id, drawFace(box.face, box.x, box.y, box.h));
      return linked && box.link !== undefined ? `<a href="#${box.link}">${svg}</a>` : svg;
    }),
  ].join("\n");
}
// HTML 版の図の本体だけの SVG の、見える範囲。座標は Stage の値のまま、周りに PAD の余白を取る。
export const viewBox = (stage: Stage) => ({ x: -PAD, y: -PAD, w: stage.w + PAD * 2, h: stage.h + PAD * 2 });
// HTML 版の図の本体だけの SVG。見出しを付けず、余白は viewBox でずらす。
// 箱と線に、HTML 版の目印（箱の data-node、線の class と data-from・data-to）が付く。図の上に状態を重ねて描く物は、目印で箱と線を探す。
export const stageSvg = (stage: Stage) => {
  const v = viewBox(stage);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${v.w}" height="${v.h}" viewBox="${v.x} ${v.y} ${v.w} ${v.h}" font-family="${FONT}">\n<defs>${DEFS}${LIT}</defs>\n${body(stage, true)}\n</svg>`;
};
