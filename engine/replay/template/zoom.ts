// 実行の再生のページの、図の欄の見え方の計算。全体が入る値の決め方（FIT）と、広げたときの字の読める見え方（readView と reveal）と、縮めたときの名前の札と右上の札の置き場を決める。画面（DOM）に触らない。
// 倍率と位置（View）と、図を動かす所は、流れの図の部品（engine/figure/panzoom.ts）にある。数は、オーナーが選んだデザイナーの試作の値。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import { type Fit, fitView, READABLE, type Size, type View } from "../../figure/panzoom";
import type { Outline } from "../../figure/stage";
import type { Mode } from "./state";

export const FAR = 0.6; // これより小さい倍率では、カードの中身の代わりに名前の札を見せる
// 全体が入る値は、1.4 倍より大きくせず、図の周りを 12 空け、上に寄せる（欄の高さを、図の高さまで縮める。残りは下の一覧が使う。図を広げている間は、一覧が見えず、図の欄が全部を使い、Fit map を押したときだけ、この値にする）
export const FIT: Fit = { most: 1.4, margin: 12, above: 0 };
// 全体が入る値（Fit map の値）。欄の大きさが決まっていなければ undefined
export const wholeView = (room: Size, size: Size) => fitView({ x: 0, y: 0, ...room }, size, FIT);
// 図を広げたときの、字の読める見え方。倍率は、横の全体が入る値を、READABLE から 100% までに収めた物で、図の全体が入る値のほうが大きい小さな図では、全体が入る値のまま。
// 図の頭から見せ、入らない続きは動かして見る。spot（見せているステップの箱）が欄の外に出るなら、それが見える所にする。欄の大きさが決まっていなければ undefined
export function readView(room: Size, size: Size, spot: Outline | undefined): View | undefined {
  const whole = wholeView(room, size);
  if (whole === undefined) return undefined;
  const k = Math.max(whole.k, Math.min(1, Math.max(READABLE, (room.w - FIT.margin * 2) / size.w)));
  const view = { k, ox: Math.max(FIT.margin, (room.w - size.w * k) / 2), oy: FIT.margin };
  return spot === undefined ? view : reveal(view, room, size, spot);
}
// 箱 spot の真ん中が、欄の中に見えているか
export const inSight = ({ k, ox, oy }: View, room: Size, spot: Outline) => {
  const [x, y] = [ox + (spot.x + spot.width / 2) * k, oy + (spot.y + spot.height / 2) * k];
  return x >= 0 && x <= room.w && y >= 0 && y <= room.h;
};
// 箱 spot の全部が欄に見えるように、倍率を変えずに動かした見え方。もう見えていれば、同じ物を返す。縦と横のそれぞれで、欄の真ん中に寄せ（図の端より外は見せない）、欄より大きい箱は、頭を欄の頭に合わせる
export function reveal(view: View, room: Size, size: Size, spot: Outline): View {
  const along = (at: number, start: number, length: number, pane: number, whole: number) => {
    const [from, long] = [start * view.k, length * view.k];
    if (at + from >= 0 && at + from + long <= pane) return at;
    if (long > pane - FIT.margin * 2) return FIT.margin - from;
    return Math.min(FIT.margin, Math.max(pane - FIT.margin - whole * view.k, pane / 2 - (from + long / 2)));
  };
  const ox = along(view.ox, spot.x, spot.width, room.w, size.w);
  const oy = along(view.oy, spot.y, spot.height, room.h, size.h);
  return ox === view.ox && oy === view.oy ? view : { k: view.k, ox, oy };
}
const FILL = 56; // 画面の上の箱の幅がこれ以上なら、名前の札を箱の大きさにする（狭ければ、箱の真ん中に置く）
// 右上の札の幅（動いている間と、ほか）、高さ、カードの右の端からの間と、縮めたときに札を大きく保つ上限（画面の倍率と、カードの幅の割合）
export const PILL = { run: 50, other: 30, height: 22, inset: 4, maxScreenPx: 0.8, maxOfCard: 0.45 };

const MAP_MIN = 440; // 図の欄に残す高さ（px）。高さ 1000 の画面の左の欄の、およそ半分
const ROSTER_EDGE = 14; // 一覧の上下の余白と線の分（試作の値）
// 図の欄に使える高さ: 左の欄の高さ left から、一覧の全部の行の高さ rows を引いた物。
// 一覧が長くても MAP_MIN は残し、入りきらない行は一覧の中でスクロールする（引くだけだと、40 行の実行で図の欄が 1px になった。issue #250）。低い窓では、一覧の側が無くならないように、半分ずつにする
export const mapRoom = (left: number, rows: number) => Math.max(left - rows - ROSTER_EDGE, Math.min(MAP_MIN, left / 2));

// 名前の札の置き場（欄の中の CSS）。box は、view の位置に左上を置く物（#world）の中の座標。広い箱（fill）では箱と同じ所と大きさ、狭い箱と点だけの図では箱の真ん中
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
