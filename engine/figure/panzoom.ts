// 図を欄の中で動かす部品。ブラウザの中で動き、ほかのファイルを読まない。図を HTML に入れるページが、図をつかんで動かす所と、拡大と縮小をする所に使う。
// 見え方は、倍率と位置の 1 組（View）だけで持ち、図（layer）に掛けた 1 つの transform で描く。
// 欄（stage）をつかむかホイールで動かし、Ctrl（Mac は ⌘）を押しながらのホイールで、指した所を中心に拡大と縮小をする（トラックパッドのつまむ動きも、Ctrl 付きのホイールで届く）。図を描く道具の定番の割り当て。
// つかんで動かした直後の押し（click）は、ページのどこにも届かせない（動かしたつもりで、カードや札を押したことにならない）。押した物の側で、動かしたかを見なくてよい。
// 全体が入る値は、ページが渡す範囲と値（Fit）から fitView で決める。ページによって違うのは、その値だけにする。読み手が動かしたか（touched）を持つので、ページは、欄の大きさが変わったときに、動かしていなければ全体が入る値に合わせ直せる。
// 入れた日: 2026-12-11
// 外す条件: ここを読み込む物が無くなったとき。

// 見え方: 倍率 k と、図の左上を置く、欄の中の位置
export type View = { k: number; ox: number; oy: number };
// 幅と高さ（図の欄や、図の大きさ）
export type Size = { w: number; h: number };
// 欄の中で、全体を収める範囲
type Room = { x: number; y: number; w: number; h: number };
// 全体が入る値の決め方。most は倍率の上限、margin は図の周りに空ける幅、above は、余った高さのうち図の上に空ける割合（0 は上に寄せる、0.5 は真ん中）。横は、いつも真ん中に置く
export type Fit = { most: number; margin: number; above: number };

// カードの中の字が読める倍率の下限。全体が入る倍率がこれより小さい図は、読ませる所では、この倍率までにして、続きは動かして見せる
export const READABLE = 0.75;

const ZOOM = {
  min: 0.1, // 手で拡大と縮小をするときの、倍率の下限と上限
  max: 4,
  wheel: 0.01, // Ctrl 付きのホイールの 1 の動きで、倍率を exp(0.01) 倍にする（トラックパッドのつまむ動きの細かい値で、指に付いて来る速さ）
  notch: 0.2, // 1 回のホイールで変える倍率の上限（exp(0.2) で約 1.22 倍。マウスのホイールの 1 刻みが、大きく跳ばない）
  least: 50, // 範囲がこれより狭いか低いときは、まだ大きさが決まっていない（ページを開いたときのビューア）
  drag: 4, // 押してから、縦と横に合わせてこれより多く動いたら、つかんで動かしたと見る（押したのに数えない）
};

// 全体が入る値。手の縮小の下限（ZOOM.min）は掛けない（掛けると、縦に長い図の下が欄の外に出た。issue #250）。size は図の大きさ。範囲の大きさが決まっていなければ undefined
export function fitView(room: Room, size: Size, fit: Fit): View | undefined {
  if (room.w < ZOOM.least || room.h < ZOOM.least) return undefined;
  const k = Math.min((room.w - fit.margin * 2) / size.w, (room.h - fit.margin * 2) / size.h, fit.most);
  return { k, ox: room.x + (room.w - size.w * k) / 2, oy: room.y + fit.margin + Math.max(0, room.h - fit.margin * 2 - size.h * k) * fit.above };
}
// 欄の中の (px, py) を動かさずに、倍率を to にする（下限と上限の間に収める。全体が入る値が下限より小さければ、いまの倍率を下限にする）
export function zoomAt({ k, ox, oy }: View, px: number, py: number, to: number): View {
  const n = Math.max(Math.min(ZOOM.min, k), Math.min(ZOOM.max, to));
  return { k: n, ox: px - ((px - ox) * n) / k, oy: py - ((py - oy) * n) / k };
}
// Ctrl 付きのホイールの動き deltaY で、倍率 k を変えた先
export const wheelTo = (k: number, deltaY: number) => k * Math.exp(Math.max(-ZOOM.notch, Math.min(ZOOM.notch, -deltaY * ZOOM.wheel)));

// stage の中の layer を、つかむかホイールで動かす。shown は、見え方が変わるたびに、新しい見え方で呼ぶ物（ページが、図の上に重ねた物を置き直す）
export function panZoom(stage: HTMLElement, layer: HTMLElement | SVGElement, shown: (view: View) => void) {
  let view: View = { k: 1, ox: 0, oy: 0 };
  let touched = false; // 読み手が図を動かしたか
  const show = (next: View) => {
    view = next;
    layer.style.transform = `translate(${view.ox}px,${view.oy}px) scale(${view.k})`;
    shown(view);
  };
  const move = (next: View) => {
    touched = true;
    show(next);
  };

  stage.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const { k, ox, oy } = view;
      if (!e.ctrlKey && !e.metaKey) return move({ k, ox: ox - e.deltaX, oy: oy - e.deltaY });
      const r = stage.getBoundingClientRect();
      move(zoomAt(view, e.clientX - r.left, e.clientY - r.top, wheelTo(k, e.deltaY)));
    },
    { passive: false },
  );
  grabToMove(stage, () => view, move);

  return {
    // いまの見え方
    view: () => view,
    // 読み手が図を動かしたか（fit で置いた後に、つかむ、ホイール、zoom で動かしたか）
    touched: () => touched,
    // ページが決めた見え方（全体が入る値か、字の読める値）にし、動かしていない印に戻す
    fit(next: View) {
      touched = false;
      show(next);
    },
    // 読み手が動かした見え方（前に取っておいた物）に戻す
    move,
    // 動かした印（touched）を変えずに、見え方を替える（ページが、見せる所へ図を送る）
    pan: show,
    // 欄の真ん中を動かさずに、倍率を k にする（拡大と縮小のボタン）
    zoom(k: number) {
      move(zoomAt(view, stage.clientWidth / 2, stage.clientHeight / 2, k));
    },
  };
}

// stage をつかんで動かす。now は、いまの見え方を返す物。move は、読み手が動かした見え方で呼ぶ物
function grabToMove(stage: HTMLElement, now: () => View, move: (next: View) => void) {
  // つかむ。押した所から ZOOM.drag を超えて動いたら、つかんで動かしたと見て、図を指に付ける
  let grab: { x: number; y: number; sx: number; sy: number } | null = null;
  let moved = false;
  stage.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    grab = { x: e.clientX - now().ox, y: e.clientY - now().oy, sx: e.clientX, sy: e.clientY };
    moved = false;
  });
  window.addEventListener("pointermove", (e) => {
    if (grab === null) return;
    if (!moved && Math.abs(e.clientX - grab.sx) + Math.abs(e.clientY - grab.sy) > ZOOM.drag) {
      moved = true;
      stage.classList.add("drag");
    }
    if (moved) move({ k: now().k, ox: e.clientX - grab.x, oy: e.clientY - grab.y });
  });
  // 離したか、途中で切れたとき（指の動きをブラウザが引き取ったときなど）は、つかむのをやめる。
  // つかんで動かした後の押しは、離したのと同じ動きの中で届くので、その間だけ、ページの全部の手前で止める（d3-drag と同じ形）
  const stop = (e: Event) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const end = (e: PointerEvent) => {
    if (grab === null) return;
    grab = null;
    stage.classList.remove("drag");
    if (!moved || e.type !== "pointerup") return;
    window.addEventListener("click", stop, true);
    setTimeout(() => window.removeEventListener("click", stop, true));
  };
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
}
