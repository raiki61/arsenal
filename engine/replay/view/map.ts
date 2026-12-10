// 実行の再生のページの、図の部品。流れの図のカードの図を、流れの図の描く所（engine/figure/stage.ts の stageSvg）で描いて置き、箱ごとに状態を重ね、欄に合わせて縮める。ブラウザの中で動く。
// 見た目と動きは、オーナーが選んだデザイナーの試作のまま:
// - 箱ごとに、カードの上へ部品を重ねる: 待っている間の薄い覆い（.veil）、状態の色の縁（.glow）、右上の札（.pill。待っている間は「届いた入力の数/入力の数」、動いている間は経過の時間）、押せる所（.hit）。
// - 図の欄の見え方は、倍率と位置の 1 組（view）だけで決め、図全体（#world）に掛けた 1 つの transform で描く。開いたときと欄の大きさが変わったときは、全体が入る値（fit）にする。
//   読み手がつかむかホイールで動かしたら、その値を保ち、Fit map で全体が入る値に戻す。動かしたかは、view が最後に合わせた値（fitted）と同じ物かで見る。
// - 0.6 倍より小さいとき（far）は、カードの中身を隠し、線と、箱ごとの名前の札（.ntag）を見せる。札は、箱が画面で 56px 以上の幅なら箱の大きさに、狭ければ箱の真ん中に置く。
//   全体が入る値で、札どうしが重なるか欄からはみ出るなら、札を点だけにする（dots。測るのは crowded の 1 か所）。点だけのときは、選んだ箱の名前だけを、ほかの点にかからない向きに出す（aside）。
// - 出力は、図の線の上を、渡す先の箱へ札（.chip）が渡る。
// 箱と線は、流れの図が付けた目印（箱の data-node、線の data-from と data-to）で探す。描く元を替えるときは、このファイル（と、図の CSS）だけを直す。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import { outlineOf, type Stage, stageSvg, viewBox } from "../../figure/stage";
import type { Mode } from "./state";

// 箱 1 つに当てる状態。sel は見せているステップ、hot はマウスが乗ったステップ（一覧の行か、名前の札）、pill は右上の札の字、got は、待っている間に入力が 1 つでも届いたか（届くまで札を出さない）
export type Look = { mode: Mode; sel: boolean; hot: boolean; pill: string; got: boolean };
type View = { k: number; ox: number; oy: number };

const FAR = 0.6; // これより小さい倍率では、カードの中身の代わりに名前の札を見せる
const ZOOM = { min: 0.1, max: 3, fitMax: 1.4 }; // 倍率の幅。全体が入る値は、fitMax より大きくしない
const PILL = { run: 50, other: 30, maxScreenPx: 0.8, maxOfCard: 0.45 }; // 右上の札の幅（動いている間と、ほか）と、縮めたときに札を大きく保つ上限（画面の倍率と、カードの幅の割合）
const NS = "http://www.w3.org/2000/svg";
const shape = (name: string, attrs: Record<string, string | number>, parent: Element) => {
  const n = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  parent.append(n);
  return n;
};
const make = (tag: string, cls: string) => {
  const n = document.createElement(tag);
  n.className = cls;
  return n;
};
const overlaps = (a: DOMRect, b: DOMRect) => a.left < b.right + 2 && b.left < a.right + 2 && a.top < b.bottom + 2 && b.top < a.bottom + 2;

// 図を stage に置く。figure は描く図（流れの図の描く所が SVG にする）、ids は状態を重ねるステップ、on は、箱か札を押したときと、札にマウスが乗ったときに呼ぶ物
export function map(stage: HTMLElement, figure: Stage, ids: string[], on: { pick: (id: string) => void; hover: (id: string | null) => void }) {
  const world = make("div", "");
  world.id = "world";
  world.innerHTML = stageSvg(figure);
  stage.append(world);
  const svg = world.querySelector("svg");
  if (svg === null) throw new Error("replay: the figure has no svg");
  const VB = viewBox(figure);
  // 図の幅と高さは、ブラウザが SVG の viewBox を持つのと同じ単精度の値にする（倍率と位置を、描いた図の大きさと揃える）
  const [W, H] = [Math.fround(VB.w), Math.fround(VB.h)];
  world.style.width = `${W}px`;
  world.style.height = `${H}px`;
  // カードを包むリンク（流れの図で、押すと文が開く所）は、ここでは開かない
  for (const a of svg.querySelectorAll("a")) a.addEventListener("click", (e) => e.preventDefault());

  let view: View = { k: 1, ox: 0, oy: 0 };
  let fitted: View | null = null; // 最後に全体が入る値にしたときの view。view がこれと同じ物なら、読み手は動かしていない
  let dots = false;
  let moved = false; // つかんで動かした（押したのに数えない）

  // 箱ごとの、カードの位置と大きさ、重ねる部品、名前の札
  const cards = ids.flatMap((id) => {
    const placed = figure.boxes.find((b) => b.id === id);
    const g = svg.querySelector(`[data-node="${CSS.escape(id)}"]`);
    const box = placed === undefined ? undefined : outlineOf(placed.face, placed.x, placed.y, placed.h);
    if (g === null || box === undefined) return [];
    const layer = shape("g", {}, g);
    const veil = shape("rect", { ...box, class: "veil" }, layer);
    const glow = shape("rect", { ...box, class: "glow" }, layer);
    const pill = shape("g", { class: "pill" }, layer);
    const pillBox = shape("rect", { height: 22, rx: 11 }, pill);
    const pillText = shape("text", { y: 15.5, "text-anchor": "middle" }, pill);
    const hit = shape("rect", { ...box, class: "hit" }, layer);
    shape("title", {}, hit).textContent = id;
    hit.addEventListener("click", () => {
      if (!moved) on.pick(id);
    });
    const tag = make("div", "ntag");
    tag.title = id;
    const name = document.createElement("b");
    name.textContent = id;
    const small = document.createElement("small");
    tag.append(name, small);
    tag.onclick = () => on.pick(id);
    tag.onmouseenter = () => on.hover(id);
    tag.onmouseleave = () => on.hover(null);
    stage.append(tag);
    const look: Look = { mode: "wait", sel: false, hot: false, pill: "", got: false };
    return [{ id, box, veil, glow, pill, pillBox, pillText, tag, name, small, look }];
  });
  type Card = (typeof cards)[number];

  // 名前の札を、いまの view と状態で置く。札は、カードと同じ所（広い箱）か、カードの真ん中（狭い箱と点）に置く
  const placeTag = (c: Card) => {
    const { k, ox, oy } = view;
    const w = c.box.width * k;
    const big = w >= 56 && !dots;
    c.tag.className = `ntag ${c.look.mode}${big ? " fill" : ""}${c.look.sel ? " sel" : ""}`;
    c.small.textContent = c.look.mode === "done" ? "" : c.pill.textContent;
    c.tag.style.cssText = big
      ? `left:${ox + c.box.x * k}px;top:${oy + c.box.y * k}px;width:${w}px;height:${c.box.height * k}px`
      : `left:${ox + (c.box.x + c.box.width / 2) * k}px;top:${oy + (c.box.y + c.box.height / 2) * k}px`;
  };
  // 右上の札: 縮めても読める大きさに保つ（倍率で割った大きさまで、カードの幅の割合まで）
  const placePill = (c: Card) => {
    const w = c.look.mode === "run" ? PILL.run : PILL.other;
    const s = Math.max(1, Math.min(PILL.maxScreenPx / view.k, (c.box.width * PILL.maxOfCard) / PILL.run));
    c.pillBox.setAttribute("width", String(w));
    c.pillText.setAttribute("x", String(w / 2));
    c.pill.setAttribute("transform", `translate(${c.box.x + c.box.width - w * s - 4},${c.box.y - 11 * s}) scale(${s})`);
  };
  // 点だけのとき、選んだ箱の名前を、上、右、左、下のうち、ほかの点にかからない最初の向きに出し、欄の中に収める
  const aside = () => {
    const s = cards.find((c) => c.look.sel);
    if (s === undefined || !dots) return;
    const pane = stage.getBoundingClientRect();
    const others = cards.filter((c) => c !== s).map((c) => c.tag.getBoundingClientRect());
    const put = (side: string) => {
      s.tag.classList.remove("side", "lside", "under");
      if (side !== "") s.tag.classList.add(side);
      s.name.style.translate = "";
      const r = s.name.getBoundingClientRect();
      const dx = r.left < pane.left + 2 ? pane.left + 2 - r.left : r.right > pane.right - 2 ? pane.right - 2 - r.right : 0;
      const dy = r.top < pane.top + 1 ? pane.top + 1 - r.top : 0;
      if (dx !== 0 || dy !== 0) s.name.style.translate = `${dx}px ${dy}px`;
      return s.name.getBoundingClientRect();
    };
    for (const side of ["", "side", "lside", "under"]) if (!others.some((o) => overlaps(put(side), o))) return;
    put("");
  };
  const place = () => {
    stage.classList.toggle("far", view.k < FAR);
    stage.classList.toggle("dots", dots);
    for (const c of cards) placeTag(c);
    world.style.transform = `translate(${view.ox}px,${view.oy}px) scale(${view.k})`;
    for (const c of cards) placePill(c);
    aside();
  };
  // 名前の札が、重なるか、欄の横からはみ出るか
  const crowded = (width: number) => {
    const rs = cards.map((c) => c.tag.getBoundingClientRect());
    return rs.some((a, i) => a.left < 0 || a.right > width || rs.some((b, j) => j > i && overlaps(a, b)));
  };
  // 全体が入る値にする。room は、図の欄に使える幅と高さ。欄の高さは、図の高さまで縮める（残りは、下の一覧が使う）
  const fit = (room: { w: number; h: number }) => {
    if (room.w < 50 || room.h < 50) return;
    const k = Math.max(ZOOM.min, Math.min((room.w - 24) / W, (room.h - 24) / H, ZOOM.fitMax));
    stage.style.height = `${Math.min(room.h, H * k + 24)}px`;
    view = fitted = { k, ox: (room.w - W * k) / 2, oy: 12 };
    dots = false;
    place();
    if (k < FAR && crowded(room.w)) {
      dots = true;
      place();
    }
  };
  // 読み手が動かした値にする
  const move = (next: View) => {
    view = next;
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
    if (Math.abs(e.clientX - grab.sx) + Math.abs(e.clientY - grab.sy) > 4) {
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
      const [px, py] = [e.clientX - r.left, e.clientY - r.top];
      const nk = Math.max(ZOOM.min, Math.min(ZOOM.max, k * Math.exp(-e.deltaY * 0.004)));
      move({ k: nk, ox: px - ((px - ox) * nk) / k, oy: py - ((py - oy) * nk) / k });
    },
    { passive: false },
  );

  // 出力が線を渡る札
  let flights: { c: HTMLElement; path: SVGPathElement; len: number; p: number }[] = [];
  return {
    // 箱に状態を当てる。名前の札と右上の札の置き場は、状態で変わるので置き直す
    paint(id: string, look: Look) {
      const c = cards.find((x) => x.id === id);
      if (c === undefined) return;
      c.look = look;
      c.veil.classList.toggle("off", look.mode !== "wait" && look.mode !== "skip");
      c.glow.setAttribute("class", `glow ${look.mode === "wait" ? "" : look.mode}${look.sel ? " sel" : ""}${look.hot ? " hot" : ""}`);
      c.pill.setAttribute("class", `pill ${look.mode}${look.mode === "wait" && look.got ? " got" : ""}`);
      c.pillText.textContent = look.pill;
    },
    place,
    fit,
    // 欄の大きさが変わったとき: 読み手が動かしていなければ、全体が入る値に合わせ直す
    refit(room: { w: number; h: number }) {
      if (view === fitted) fit(room);
    },
    // 出力が、線の上を from から to へ渡る札を出す。線が無ければ出さない
    fly(from: string, to: string) {
      const path = svg.querySelector<SVGPathElement>(`path.edge[data-from="${CSS.escape(from)}"][data-to="${CSS.escape(to)}"]`);
      if (path === null) return;
      const c = make("div", "chip");
      c.textContent = "output";
      world.append(c);
      flights.push({ c, path, len: path.getTotalLength(), p: 0 });
    },
    // 札を dt（実時間）× speed だけ進める。渡り終えた札は消す。札の字は、倍率によらず同じ大きさに見せる
    flight(dt: number, speed: number, flightMs: number) {
      flights = flights.filter((f) => {
        f.p += (dt * speed) / flightMs;
        if (f.p >= 1) {
          f.c.remove();
          return false;
        }
        const pt = f.path.getPointAtLength(f.len * f.p);
        f.c.style.left = `${pt.x - VB.x}px`;
        f.c.style.top = `${pt.y - VB.y}px`;
        f.c.style.fontSize = `${12 / view.k}px`;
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
