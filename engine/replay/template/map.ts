// 実行の再生のページの、図の部品。流れの図のカードの図を、流れの図の描く所（engine/figure/stage.ts の stageSvg）で描いて置き、箱ごとに状態を重ね、欄に合わせて縮める。ブラウザの中で動く。
// 見た目と動きは、オーナーが選んだデザイナーの試作のまま:
// - 箱ごとに、カードの上へ部品を重ねる: 待っている間の薄い覆い（.veil）、状態の色の縁（.glow）、右上の札（.pill。待っている間は「届いた入力の数/入力の数」、動いている間は経過の時間）、押せる所（.hit）。
// - 図の欄の見え方は、倍率と位置の 1 組（view）だけで決め、図全体（#world）に掛けた 1 つの transform で描く。開いたときと欄の大きさが変わったときは、全体が入る値（fit）にする。
//   読み手がつかむかホイールで動かしたら、その値を保ち、Fit map で全体が入る値に戻す。
// - 縮めたとき（far）は、カードの中身を隠し、線と、箱ごとの名前の札（.ntag）を見せる。全体が入る値で、札どうしが重なるか欄からはみ出るなら、札を点だけにする（dots）。
//   点だけのときは、選んだ箱の名前だけを、ほかの点にかからない向きに出す（aside）。
// - 出力は、図の線の上を、渡す先の箱へ札（.chip）が渡る。
// 見え方の計算は zoom.ts にある。ここは、計算した値を画面に当て、操作を受ける。札の字の大きさは置いた後にしか分からないので、重なりとはみ出しは、置いてから測る（crowded と aside の 2 か所）。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import { type Outline, outlineOf, type Stage, stageSvg, viewBox } from "../../figure/stage";
import { make } from "./message";
import { type Mode, PLAY } from "./state";
import { FAR, fitView, PILL, pillPlace, tagPlace, type View, zoomAt } from "./zoom";

// 箱 1 つに当てる状態。sel は見せているステップ、hot はマウスが乗ったステップ（一覧の行か、名前の札）、pill は右上の札の字、got は、待っている間に入力が 1 つでも届いたか（届くまで札を出さない）
type Look = { mode: Mode; sel: boolean; hot: boolean; pill: string; got: boolean };

// 点だけのとき、選んだ箱の名前を出す向き: 上（""）、右、左、下の順に試す
const SIDES = ["", "side", "lside", "under"] as const;
type Side = (typeof SIDES)[number];
const DRAG = 4; // 押してから、縦と横に合わせてこれより多く動いたら、つかんで動かしたと見る（押したのに数えない）
const CLEAR = { gap: 2, edge: 2, top: 1 }; // 札どうしの間に空ける幅と、選んだ箱の名前を欄の横と上の端から離す幅
const CHIP_PX = 12; // 線を渡る札の、画面の上の字の大きさ
const NS = "http://www.w3.org/2000/svg";
const shape = (name: string, attrs: Record<string, string | number>, parent: Element) => {
  const n = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  parent.append(n);
  return n;
};
const overlaps = (a: DOMRect, b: DOMRect) => a.left < b.right + CLEAR.gap && b.left < a.right + CLEAR.gap && a.top < b.bottom + CLEAR.gap && b.top < a.bottom + CLEAR.gap;

// 図を stage に置く。figure は描く図、ids は状態を重ねるステップ、on は、箱か札を押したときと、札にマウスが乗ったときに呼ぶ物
export function map(stage: HTMLElement, figure: Stage, ids: string[], on: { pick: (id: string) => void; hover: (id: string | null) => void }) {
  const world = document.createElement("div");
  world.id = "world";
  world.innerHTML = stageSvg(figure);
  stage.append(world);
  const svg = world.querySelector("svg");
  if (svg === null) throw new Error("replay: the figure has no svg");
  const VB = viewBox(figure);
  // 図の座標の点を、#world の中の座標にする（viewBox の左上が、#world の左上に来る）。名前の札と、線を渡る札は、#world の中に置く
  const onWorld = (p: { x: number; y: number }) => ({ x: p.x - VB.x, y: p.y - VB.y });
  // 図の幅と高さは、ブラウザが SVG の viewBox を持つのと同じ単精度の値にする（倍率と位置を、描いた図の大きさと揃える）。倍精度のままにすると、倍率と位置の値が変わり、試作と画素が変わる（確かめた）
  const [W, H] = [Math.fround(VB.w), Math.fround(VB.h)];
  world.style.width = `${W}px`;
  world.style.height = `${H}px`;
  // カードを包むリンク（流れの図で、押すと文が開く所）は、ここでは開かない
  for (const a of svg.querySelectorAll("a")) a.addEventListener("click", (e) => e.preventDefault());

  let view: View = { k: 1, ox: 0, oy: 0 };
  let touched = false; // 読み手が図を動かしたか。動かしていなければ、欄の大きさが変わるたびに全体が入る値に合わせ直す（開いたときに欄が小さすぎて合わせられなかったときも）
  let dots = false;
  let moved = false; // つかんで動かした（押したのに数えない）

  // 箱ごとの、カードの外形、重ねる部品、名前の札
  type Card = {
    box: Outline;
    veil: SVGElement;
    glow: SVGElement;
    pill: SVGElement;
    pillBox: SVGElement;
    pillText: SVGElement;
    tag: HTMLElement;
    name: HTMLElement;
    small: HTMLElement;
    look: Look;
    spot: Outline; // 名前の札を置く外形（#world の中の座標）
  };
  const cards = new Map<string, Card>();
  const boxes = new Map(figure.boxes.map((b) => [b.id, b]));
  for (const id of ids) {
    const placed = boxes.get(id);
    const g = svg.querySelector(`[data-node="${CSS.escape(id)}"]`);
    const box = placed === undefined ? undefined : outlineOf(placed.face, placed.x, placed.y, placed.h);
    if (g === null || box === undefined) throw new Error(`replay: the figure has no box for step ${id}`);
    const layer = shape("g", {}, g);
    const veil = shape("rect", { ...box, class: "veil" }, layer);
    const glow = shape("rect", { ...box, class: "glow" }, layer);
    const pill = shape("g", { class: "pill" }, layer);
    const pillBox = shape("rect", { height: PILL.height, rx: PILL.height / 2 }, pill);
    const pillText = shape("text", { y: 15.5, "text-anchor": "middle" }, pill); // 字の縦の真ん中
    const hit = shape("rect", { ...box, class: "hit" }, layer);
    shape("title", {}, hit).textContent = id;
    hit.addEventListener("click", () => {
      if (!moved) on.pick(id);
    });
    const tag = make("div", "ntag");
    tag.title = id;
    const name = make("b", "", id);
    const small = make("small");
    tag.append(name, small);
    tag.onclick = () => on.pick(id);
    tag.onmouseenter = () => on.hover(id);
    tag.onmouseleave = () => on.hover(null);
    stage.append(tag);
    cards.set(id, {
      box,
      veil,
      glow,
      pill,
      pillBox,
      pillText,
      tag,
      name,
      small,
      look: { mode: "wait", sel: false, hot: false, pill: "", got: false },
      spot: { ...box, ...onWorld(box) },
    });
  }

  // 名前の札と、右上の札を、いまの view と状態で置く
  const placeTag = (c: Card) => {
    const { fill, css } = tagPlace(c.spot, view, dots);
    c.tag.className = `ntag ${c.look.mode}${fill ? " fill" : ""}${c.look.sel ? " sel" : ""}`;
    c.small.textContent = c.look.mode === "done" ? "" : c.look.pill;
    c.tag.style.cssText = css;
  };
  const placePill = (c: Card) => {
    const { w, transform } = pillPlace(c.box, c.look.mode, view.k);
    c.pillBox.setAttribute("width", String(w));
    c.pillText.setAttribute("x", String(w / 2));
    c.pill.setAttribute("transform", transform);
  };
  // 点だけのとき、選んだ箱の名前を、上、右、左、下のうち、ほかの点にかからない最初の向きに出し、欄の中に収める
  const aside = () => {
    const s = [...cards.values()].find((c) => c.look.sel);
    if (s === undefined || !dots) return;
    const pane = stage.getBoundingClientRect();
    const others = [...cards.values()].filter((c) => c !== s).map((c) => c.tag.getBoundingClientRect());
    const put = (side: Side) => {
      s.tag.classList.remove("side", "lside", "under");
      if (side !== "") s.tag.classList.add(side);
      s.name.style.translate = "";
      const r = s.name.getBoundingClientRect();
      const dx = r.left < pane.left + CLEAR.edge ? pane.left + CLEAR.edge - r.left : r.right > pane.right - CLEAR.edge ? pane.right - CLEAR.edge - r.right : 0;
      const dy = r.top < pane.top + CLEAR.top ? pane.top + CLEAR.top - r.top : 0;
      if (dx !== 0 || dy !== 0) s.name.style.translate = `${dx}px ${dy}px`;
      return s.name.getBoundingClientRect();
    };
    for (const side of SIDES) if (!others.some((o) => overlaps(put(side), o))) return;
    put("");
  };
  const place = () => {
    stage.classList.toggle("far", view.k < FAR);
    stage.classList.toggle("dots", dots);
    for (const c of cards.values()) placeTag(c);
    world.style.transform = `translate(${view.ox}px,${view.oy}px) scale(${view.k})`;
    for (const c of cards.values()) placePill(c);
    aside();
  };
  // 名前の札が、重なるか、欄の横からはみ出るか
  const crowded = () => {
    const pane = stage.getBoundingClientRect();
    const rs = [...cards.values()].map((c) => c.tag.getBoundingClientRect());
    return rs.some((a, i) => a.left < pane.left || a.right > pane.right || rs.some((b, j) => j > i && overlaps(a, b)));
  };
  // 全体が入る値にする。room は、図の欄に使える幅と高さ
  const fit = (room: { w: number; h: number }) => {
    const fitted = fitView(room, W, H);
    if (fitted === undefined) return;
    stage.style.height = `${fitted.height}px`;
    view = fitted.view;
    touched = false;
    dots = false;
    place();
    if (view.k < FAR && crowded()) {
      dots = true;
      place();
    }
  };
  // 読み手が動かした値にする
  const move = (next: View) => {
    view = next;
    touched = true;
    place();
  };

  // つかむと動かし、ホイールで動かし、Ctrl（Mac は ⌘）を押しながらのホイールで、指した所を中心に拡大と縮小
  let grab: { x: number; y: number; sx: number; sy: number } | null = null;
  stage.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    grab = { x: e.clientX - view.ox, y: e.clientY - view.oy, sx: e.clientX, sy: e.clientY };
    moved = false;
  });
  window.addEventListener("pointermove", (e) => {
    if (grab === null) return;
    if (Math.abs(e.clientX - grab.sx) + Math.abs(e.clientY - grab.sy) > DRAG) {
      moved = true;
      stage.classList.add("drag");
    }
    if (moved) move({ k: view.k, ox: e.clientX - grab.x, oy: e.clientY - grab.y });
  });
  window.addEventListener("pointerup", () => {
    grab = null;
    stage.classList.remove("drag");
  });
  stage.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const { k, ox, oy } = view;
      if (!e.ctrlKey && !e.metaKey) return move({ k, ox: ox - e.deltaX, oy: oy - e.deltaY });
      const r = stage.getBoundingClientRect();
      move(zoomAt(view, e.clientX - r.left, e.clientY - r.top, e.deltaY));
    },
    { passive: false },
  );

  // 出力が線を渡る札
  let flights: { c: HTMLElement; path: SVGPathElement; len: number; p: number }[] = [];
  return {
    // 箱に状態を当てる
    paint(id: string, look: Look) {
      const c = cards.get(id);
      if (c === undefined) return;
      c.look = look;
      c.veil.classList.toggle("off", look.mode !== "wait" && look.mode !== "skip");
      c.glow.setAttribute("class", `glow ${look.mode === "wait" ? "" : look.mode}${look.sel ? " sel" : ""}${look.hot ? " hot" : ""}`);
      c.pill.setAttribute("class", `pill ${look.mode}${look.mode === "wait" && look.got ? " got" : ""}`);
      c.pillText.textContent = look.pill;
    },
    // 名前の札と右上の札を、当てた状態で置き直す
    place,
    fit,
    // 欄の大きさが変わったとき: 読み手が動かしていなければ、全体が入る値に合わせ直す
    refit(room: { w: number; h: number }) {
      if (!touched) fit(room);
    },
    // 出力が、線の上を from から to へ渡る札を出す。渡す先は依存（箱どうしの線）から決まるので、線は必ずある。線の上の点は、描いた線の形からしか分からないので、描いた線に聞く
    fly(from: string, to: string) {
      const path = svg.querySelector<SVGPathElement>(`path.edge[data-from="${CSS.escape(from)}"][data-to="${CSS.escape(to)}"]`);
      if (path === null) throw new Error(`replay: the figure has no line from ${from} to ${to}`);
      const c = make("div", "chip", "output");
      world.append(c);
      flights.push({ c, path, len: path.getTotalLength(), p: 0 });
    },
    // 札を dt（実時間）× speed だけ進める。渡り終えた札は消す。札の字は、倍率によらず同じ大きさに見せる
    flight(dt: number, speed: number) {
      flights = flights.filter((f) => {
        f.p += (dt * speed) / PLAY.flightMs;
        if (f.p >= 1) {
          f.c.remove();
          return false;
        }
        const pt = f.path.getPointAtLength(f.len * f.p);
        const at = onWorld(pt);
        f.c.style.left = `${at.x}px`;
        f.c.style.top = `${at.y}px`;
        f.c.style.fontSize = `${CHIP_PX / view.k}px`;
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
