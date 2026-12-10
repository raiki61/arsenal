// 流れの図の見た目の決まりのうち、図の上に別の物を重ねて描く物が、同じ値で描くのに引く物: 色と字体、線の矢じりと影、線の折れ目の丸め方、名前の箱の大きさ。figure.ts も、ここから引く。
// figure.ts から分けた訳: 引く物には、ブラウザ向けにまとめるスクリプト（実行の再生のページ）がある。figure.ts は node: と配置の道具を読むので、まとめると、それを引き込む。ここは、ほかのファイルを読まない。
// 入れた日: 2026-12-10
// 外す条件: 流れの図（figure.ts）を外すとき。

export type Point = { x: number; y: number };

// 色の決まり。図と HTML で同じ物を使う。
export const INK = { strong: "#0f172a", body: "#334155", muted: "#64748b", faint: "#94a3b8", line: "#e2e8f0", soft: "#f1f5f9", accent: "#4f46e5", bg: "#f8fafc" }; // bg は、図の地の色
export const FONT = "Inter,'Noto Sans JP','Hiragino Sans',system-ui,sans-serif";
// 色（INK）を CSS の変数にした宣言。流れの図の HTML と、再生のページが、:root に入れる。
export const VARS = Object.entries(INK)
  .map(([name, color]) => `--${name}:${color}`)
  .join(";");

// 線の矢じりと、カードの影。図の本体が使うので、SVG 版にも HTML 版にも入れる。
export const DEFS =
  `<marker id="ar" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0.5 L7,4 L0,7.5 z" fill="#cbd5e1"/></marker>` +
  '<filter id="lift" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.07"/></filter>';

// 線の折れ目を丸める。図の線を描く物が、同じ形で描くのに使う。
export function path(points: Point[]): string {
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

// 名前の箱の大きさの決まり。名前の字の大きさ（px）、名前の左右に空ける幅（左に印を 1 つ置ける幅）、高さ（名前の行と、その下の 1 行）。名前の箱を描く物は、同じ値で描く。
export const NAMEBOX = { px: 11.5, side: 16, min: 64, h: 42 };
