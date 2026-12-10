// 実行の再生のページの、図の欄の見え方の計算。倍率と位置（View）と、縮めたときの名前の札と右上の札の置き場を決める。画面（DOM）に触らない。
// 数は、オーナーが選んだデザイナーの試作の値。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import type { Mode } from "./state";

// 図の欄の見え方: 倍率 k と、図の左上を置く欄の中の位置
export type View = { k: number; ox: number; oy: number };
// カードの外形（図の座標）
export type Outline = { x: number; y: number; width: number; height: number };

export const FAR = 0.6; // これより小さい倍率では、カードの中身の代わりに名前の札を見せる
const ZOOM = {
  min: 0.1, // 倍率の下限と上限
  max: 3,
  fitMax: 1.4, // 全体が入る値は、これより大きくしない
  margin: 12, // 全体が入る値で、図の周りに空ける幅
  wheel: 0.004, // ホイールの 1 の動きで、倍率を exp(0.004) 倍にする
  least: 50, // 欄がこれより狭いか低いときは、まだ大きさが決まっていない（ページを開いたときのビューア）
};
const FILL = 56; // 画面の上の箱の幅がこれ以上なら、名前の札を箱の大きさにする（狭ければ、箱の真ん中に置く）
// 右上の札の幅（動いている間と、ほか）、高さ、カードの右の端からの間と、縮めたときに札を大きく保つ上限（画面の倍率と、カードの幅の割合）
export const PILL = { run: 50, other: 30, height: 22, inset: 4, maxScreenPx: 0.8, maxOfCard: 0.45 };

// 全体が入る値。room は図の欄に使える幅と高さ、W と H は図の大きさ。height は欄の高さ（図の高さまで縮め、残りは下の一覧が使う）。欄の大きさが決まっていなければ undefined
export function fitView(room: { w: number; h: number }, W: number, H: number): { view: View; height: number } | undefined {
  if (room.w < ZOOM.least || room.h < ZOOM.least) return undefined;
  const k = Math.max(ZOOM.min, Math.min((room.w - ZOOM.margin * 2) / W, (room.h - ZOOM.margin * 2) / H, ZOOM.fitMax));
  return { view: { k, ox: (room.w - W * k) / 2, oy: ZOOM.margin }, height: Math.min(room.h, H * k + ZOOM.margin * 2) };
}
// ホイールで、欄の中の (px, py) を中心に拡大と縮小する
export function zoomAt({ k, ox, oy }: View, px: number, py: number, deltaY: number): View {
  const nk = Math.max(ZOOM.min, Math.min(ZOOM.max, k * Math.exp(-deltaY * ZOOM.wheel)));
  return { k: nk, ox: px - ((px - ox) * nk) / k, oy: py - ((py - oy) * nk) / k };
}
// 名前の札の置き場（欄の中の CSS）。広い箱（fill）では箱と同じ所と大きさ、狭い箱と点だけの図では箱の真ん中
export function tagPlace(box: Outline, { k, ox, oy }: View, dots: boolean): { fill: boolean; css: string } {
  const w = box.width * k;
  const fill = w >= FILL && !dots;
  return {
    fill,
    css: fill ? `left:${ox + box.x * k}px;top:${oy + box.y * k}px;width:${w}px;height:${box.height * k}px` : `left:${ox + (box.x + box.width / 2) * k}px;top:${oy + (box.y + box.height / 2) * k}px`,
  };
}
// 右上の札の幅と置き場（図の座標の transform）。縮めても読める大きさに保つ（倍率で割った大きさまで、カードの幅の割合まで）
export function pillPlace(box: Outline, mode: Mode, k: number): { w: number; transform: string } {
  const w = mode === "run" ? PILL.run : PILL.other;
  const s = Math.max(1, Math.min(PILL.maxScreenPx / k, (box.width * PILL.maxOfCard) / PILL.run));
  return { w, transform: `translate(${box.x + box.width - w * s - PILL.inset},${box.y - (PILL.height / 2) * s}) scale(${s})` };
}
