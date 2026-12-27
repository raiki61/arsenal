// 実行の再生のページの、図の部品。流れの図のカードの図を、流れの図の描く所（engine/figure/stage.ts の stageSvg）で描いて置き、箱ごとに状態を重ね、欄に合わせて縮める。ブラウザの中で動く。
// 見た目と動き（どこまでが試作のままかは、style.css の頭）:
// - 箱ごとに、カードの上へ部品を重ねる: 待っている間の薄い覆い（.veil）、状態の色の縁（.glow）、右上の札（.pill。待っている間は「届いた入力の数/入力の数」、動いている間は経過の時間）、押せる所（.hit）。
// - 図の欄の見え方は、倍率と位置の 1 組（view）だけで決め、図全体（#world）に掛けた 1 つの transform で描く（流れの図の部品 panzoom.ts）。開いたときと欄の大きさが変わったときは、全体が入る値（fit）にする。
//   読み手がつかむかホイールで動かしたら、その値を保ち、Fit map で全体が入る値に戻す。
//   図を広げたとき（widen）は、カードの中の字が読める値（zoom.ts の readView）にし、入らない続きは動かして見る。元の配置に戻すと（narrow）、広げる前の見え方に戻す。
// - 縮めたとき（far）は、カードの中身を隠し、線と、箱ごとの名前の札（.ntag）を見せる。全体が入る値で、札どうしが重なるか欄からはみ出るなら、札を点だけにする（dots）。
//   点だけのときも、箱ごとの名前を、ほかの点と名前にかからない向きに出す（aside）。置けない名前は出さず、選んだ箱の名前は先に置く。
// - 出力は、図の線の上を、渡す先の箱へ札（.chip）が渡る。縮めたとき（far）は、札を字の無い横長の粒にする（受け手の多いステップで、札が重なって欄の外で切れたため。issue #101）。
// 図をつかんで動かす所と、拡大と縮小をする所は、流れの図の部品（engine/figure/panzoom.ts）に任せる。見え方の計算は zoom.ts にある。ここは、見え方が変わるたびに、図の上に重ねた物を置き直す。札の字の大きさは置いた後にしか分からないので、重なりとはみ出しは、置いてから測る（crowded と aside の 2 か所）。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import { fitView, panZoom, type View } from "../../figure/panzoom";
import { type Edge, type Outline, outlineOf, type Stage, stageSvg, viewBox } from "../../figure/stage";
import { make } from "./dom";
import { lineOf, type Mode, PLAY, type Played } from "./state";
import { FAR, FIT, inSight, PILL, pillPlace, readView, reveal, tagPlace } from "./zoom";

// 箱 1 つに当てる状態。sel は見せているステップ、hot はマウスが乗ったステップ（一覧の行か、名前の札）、pill は右上の札の字、got は、待っている間に入力が 1 つでも届いたか（届くまで札を出さない）
type Look = { mode: Mode; sel: boolean; hot: boolean; pill: string; got: boolean };

// 点だけのとき、箱の名前を出す向き: 上（""）、右、左、下、1 段離した上と下の順に試す（後の 2 つは、ステップの多い図で、近い向きが全部ふさがったとき）
const SIDES = ["", "side", "lside", "under", "over2", "under2"] as const;
type Side = (typeof SIDES)[number];
const SIDE_CLASSES = SIDES.filter((x) => x !== ""); // 向きの class（上は class を付けない）
const CLEAR = { gap: 2, edge: 2, top: 1 }; // 札どうしの間に空ける幅と、点だけのときの名前を欄の横と上の端から離す幅
const CHIP_PX = 12; // 線を渡る札の、画面の上の字の大きさ
const NS = "http://www.w3.org/2000/svg";
const shape = (name: string, attrs: Record<string, string | number>, parent: Element) => {
  const n = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  parent.append(n);
  return n;
};
const overlaps = (a: DOMRect, b: DOMRect) => a.left < b.right + CLEAR.gap && b.left < a.right + CLEAR.gap && a.top < b.bottom + CLEAR.gap && b.top < a.bottom + CLEAR.gap;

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
// 図の欄に使える幅と高さ
type Room = { w: number; h: number };
// 箱か札を押したときと、札にマウスが乗ったときに呼ぶ物
type On = { pick: (id: string) => void; hover: (id: string | null) => void };
// 図の座標の点を、#world の中の座標にする物
type ToWorld = (p: { x: number; y: number }) => { x: number; y: number };

// 図を stage に置く。figure は描く図、ids は状態を重ねるステップ、on は、箱か札を押したときと、札にマウスが乗ったときに呼ぶ物
export function map(stage: HTMLElement, figure: Stage, ids: string[], on: On) {
  const { world, svg, VB, W, H } = mount(stage, figure);
  // 図の座標の点を、#world の中の座標にする（viewBox の左上が、#world の左上に来る）。名前の札と、線を渡る札は、#world の中に置く
  const onWorld: ToWorld = (p) => ({ x: p.x - VB.x, y: p.y - VB.y });
  const cards = overlays(stage, svg, figure, ids, on, onWorld);
  const sight = new Sight(stage, world, { w: W, h: H }, cards);
  return {
    // 箱に状態を当てる
    paint(id: string, look: Look) {
      const c = cards.get(id);
      if (c !== undefined) paintCard(c, look);
    },
    sight,
    ...flights(world, svg, figure.edges, onWorld, () => sight.scale()),
  };
}
// 図の欄の見え方を決めて、図と、重ねた物を置く
class Sight {
  private dots = false;
  private reading = false; // 読み手が動かしていないときの見え方が、字の読める値か（ほかは、全体が入る値）
  private kept: View | undefined; // 広げる前に、読み手が動かしていた見え方
  private seen: Outline | undefined; // 広げている間に、最後に見せたステップの箱
  private readonly zoom: ReturnType<typeof panZoom>; // 図を動かす所。見え方が変わるたびに、重ねた物を置き直す

  // size は図の大きさ
  constructor(
    private readonly stage: HTMLElement,
    world: HTMLElement,
    private readonly size: Room,
    private readonly cards: Map<string, Card>,
  ) {
    this.zoom = panZoom(stage, world, () => this.place());
  }
  // いまの倍率
  scale() {
    return this.zoom.view().k;
  }
  // 名前の札と右上の札を、いまの見え方と、当てた状態で置く
  place() {
    placeAll(this.stage, this.cards, this.zoom.view(), this.dots);
  }
  // 見せているステップの箱
  private spot() {
    return [...this.cards.values()].find((c) => c.look.sel)?.spot;
  }
  // 読み手が動かしていないときの見え方。room は、図の欄に使える幅と高さ。欄の高さも、図の高さまで縮めて付ける（読み手が図を動かしていても、欄は使える高さに合わせる）
  private resize(room: Room) {
    const view = this.reading ? readView(room, this.size, this.spot()) : fitView({ x: 0, y: 0, ...room }, this.size, FIT);
    if (view !== undefined) this.stage.style.height = `${Math.min(room.h, this.size.h * view.k + FIT.margin * 2)}px`;
    return view;
  }
  // 読み手が動かしていないときの見え方にする
  private settle(room: Room) {
    const view = this.resize(room);
    if (view === undefined) return;
    this.dots = false;
    this.zoom.fit(view);
    if (view.k < FAR && crowded(this.stage, this.cards)) {
      this.dots = true;
      this.place();
    }
  }
  // 全体が入る値にする
  fit(room: Room) {
    this.reading = false;
    this.settle(room);
  }
  // 図を広げた: 字の読める値にする。読み手が動かしていた見え方は、取っておく
  widen(room: Room) {
    this.kept = this.zoom.touched() ? this.zoom.view() : undefined;
    this.reading = true;
    this.seen = this.spot();
    this.settle(room);
  }
  // 元の配置に戻した: 広げる前の見え方に戻す
  narrow(room: Room) {
    this.fit(room);
    if (this.kept !== undefined) this.zoom.move(this.kept);
  }
  // 見せるステップが替わったら、その箱が見える所まで図を動かす（倍率は変えない）。前に見せていた箱が欄に見えているときだけ動かす: 読み手が図を動かして、ほかの所を見ている間は、引き戻さない。
  // ログの画面が、一番下を見ている間だけ、新しい行へ送るのと同じ形（会話の列の pinned も同じ）
  follow() {
    const [spot, before] = [this.spot(), this.seen];
    if (spot === before) return;
    this.seen = spot;
    const view = this.zoom.view();
    const pane = { w: this.stage.clientWidth, h: this.stage.clientHeight };
    if (spot === undefined || (before !== undefined && !inSight(view, pane, before))) return;
    const next = reveal(view, pane, this.size, spot);
    // 読み手が倍率を変えていたら、動かした印を残す（欄の大きさが変わったときに、倍率を戻さない）
    if (this.zoom.touched()) this.zoom.move(next);
    else this.zoom.fit(next);
  }
  // 欄の大きさが変わったとき: 読み手が動かしていなければ、その欄での見え方に合わせ直す。動かしていれば、欄の高さだけを合わせ、見え方は変えない（点だけの図の名前は、欄の端に合わせて置くので、置き直す）
  refit(room: Room) {
    if (!this.zoom.touched()) {
      this.settle(room);
      return;
    }
    this.resize(room);
    if (this.dots) this.place();
  }
}
// 図を #world に描いて stage に置き、#world に図の大きさを付ける。W と H は図の幅と高さ
const mount = (stage: HTMLElement, figure: Stage) => {
  const world = make("div");
  world.id = "world";
  world.innerHTML = stageSvg(figure);
  stage.append(world);
  const svg = world.querySelector("svg");
  if (svg === null) throw new Error("replay: the figure has no svg");
  const VB = viewBox(figure);
  // 図の幅と高さは、ブラウザが SVG の viewBox を持つのと同じ単精度の値にする（倍率と位置を、描いた図の大きさと揃える）。倍精度のままにすると、倍率と位置の値が変わり、試作と画素が変わる（確かめた）
  const [W, H] = [Math.fround(VB.w), Math.fround(VB.h)];
  world.style.width = `${W}px`;
  world.style.height = `${H}px`;
  // カードを包むリンク（流れの図で、押すと文が開く所）は、ここでは開かない
  for (const a of svg.querySelectorAll("a")) a.addEventListener("click", (e) => e.preventDefault());
  return { world, svg, VB, W, H };
};
// 箱ごとに、カードの上へ部品を重ね、名前の札を stage に置く
const overlays = (stage: HTMLElement, svg: SVGSVGElement, figure: Stage, ids: string[], on: On, onWorld: ToWorld) => {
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
    hit.addEventListener("click", () => on.pick(id));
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
  return cards;
};
// 箱に状態を当てる
const paintCard = (c: Card, look: Look) => {
  c.look = look;
  c.veil.classList.toggle("off", look.mode !== "wait" && look.mode !== "skip");
  c.glow.setAttribute("class", `glow ${look.mode === "wait" ? "" : look.mode}${look.sel ? " sel" : ""}${look.hot ? " hot" : ""}`);
  c.pill.setAttribute("class", `pill ${look.mode}${look.mode === "wait" && look.got ? " got" : ""}`);
  c.pillText.textContent = look.pill;
};
// 名前の札と、右上の札を、view と状態で置く。図（#world）は、部品が見え方の transform で置く
const placeAll = (stage: HTMLElement, cards: Map<string, Card>, view: View, dots: boolean) => {
  stage.classList.toggle("far", view.k < FAR);
  stage.classList.toggle("dots", dots);
  for (const c of cards.values()) {
    placeTag(c, view, dots);
    placePill(c, view.k);
  }
  aside(stage, cards, dots);
};
const placeTag = (c: Card, view: View, dots: boolean) => {
  const { fill, css } = tagPlace(c.spot, view, dots);
  c.tag.className = `ntag ${c.look.mode}${fill ? " fill" : ""}${c.look.sel ? " sel" : ""}`;
  c.small.textContent = c.look.mode === "done" ? "" : c.look.pill;
  c.tag.style.cssText = css;
  c.name.style.translate = "";
};
const placePill = (c: Card, k: number) => {
  const { w, transform } = pillPlace(c.box, c.look.mode, k);
  c.pillBox.setAttribute("width", String(w));
  c.pillText.setAttribute("x", String(w / 2));
  c.pill.setAttribute("transform", transform);
};
// 点だけのとき、どの箱の名前も、SIDES の順に、ほかの点と置き終えた名前にかからない最初の向きに出し、欄の中に収める。選んだ箱を先に置く。
// どの向きにも置けない名前は出さない（bare。点の title と一覧に名前がある）。選んだ箱の名前は、置けなくても上に出す
const aside = (stage: HTMLElement, cards: Map<string, Card>, dots: boolean) => {
  if (!dots) return;
  const pane = stage.getBoundingClientRect();
  const all = [...cards.values()];
  // 点の矩形は、名前の向きとずらしで変わらない（名前は点の外に出す子）ので、先に 1 回だけ測り、箱と組にして持つ
  const spots = all.map((c) => ({ s: c, own: c.tag.getBoundingClientRect() }));
  const order = [...spots.filter((x) => x.s.look.sel), ...spots.filter((x) => !x.s.look.sel)];
  const taken: DOMRect[] = [];
  for (const { s, own } of order) {
    const points = spots.filter((x) => x.s !== s).map((x) => x.own);
    // 自分の点も入れる（欄の端で寄せた名前が、自分の点にかぶらない）
    const others = [own, ...points, ...taken];
    // 名前の真ん中が、自分の点より、ほかの点の近くに来る向きは使わない（どの点の名前か取り違える）
    const astray = (r: DOMRect) => points.some((d) => apart(r, d) < apart(r, own));
    const put = (side: Side) => {
      s.tag.classList.remove(...SIDE_CLASSES);
      if (side !== "") s.tag.classList.add(side);
      s.name.style.translate = "";
      const r = s.name.getBoundingClientRect();
      const { dx, dy } = nudge(r, pane);
      if (dx !== 0 || dy !== 0) s.name.style.translate = `${dx}px ${dy}px`;
      return new DOMRect(r.x + dx, r.y + dy, r.width, r.height);
    };
    let placed: DOMRect | undefined;
    for (const side of SIDES) {
      const r = put(side);
      if (!others.some((o) => overlaps(r, o)) && !astray(r)) {
        placed = r;
        break;
      }
    }
    if (placed === undefined && !s.look.sel) {
      s.tag.classList.add("bare");
      continue;
    }
    taken.push(placed ?? put(""));
  }
};
// 2 つの矩形の真ん中どうしの距離
const apart = (a: DOMRect, b: DOMRect) => Math.hypot(a.x + a.width / 2 - (b.x + b.width / 2), a.y + a.height / 2 - (b.y + b.height / 2));
// 点だけのときの名前（r）を、欄（pane）の横と上の端から CLEAR だけ離して収めるのに、ずらす幅
const nudge = (r: DOMRect, pane: DOMRect) => ({
  dx: r.left < pane.left + CLEAR.edge ? pane.left + CLEAR.edge - r.left : r.right > pane.right - CLEAR.edge ? pane.right - CLEAR.edge - r.right : 0,
  dy: r.top < pane.top + CLEAR.top ? pane.top + CLEAR.top - r.top : 0,
});
// 名前の札が、重なるか、欄の横からはみ出るか
const crowded = (stage: HTMLElement, cards: Map<string, Card>) => {
  const pane = stage.getBoundingClientRect();
  const rs = [...cards.values()].map((c) => c.tag.getBoundingClientRect());
  return rs.some((a, i) => a.left < pane.left || a.right > pane.right || rs.some((b, j) => j > i && overlaps(a, b)));
};
// 出力が線を渡る札。edges は、図の線。k は、いまの倍率を返す物
const flights = (world: HTMLElement, svg: SVGSVGElement, edges: Edge[], onWorld: ToWorld, k: () => number) => {
  let flying: { c: HTMLElement; path: SVGPathElement; len: number; p: number }[] = [];
  return {
    // 出力が、線の上を from から to へ渡る札を出す。線の上の点は、描いた線の形からしか分からないので、描いた線に聞く。
    // 線が見つからなければ、開発者用のコンソールに書いて、札を出さない（投げると、札 1 つのために再生の全部が止まる。issue #250）。どの組にも図の線がある事は、state.test.ts が全部のワークフローで見る
    fly(from: Played, to: Played) {
      const line = lineOf(edges, from, to);
      const path = line && svg.querySelector<SVGPathElement>(`path.edge[data-from="${CSS.escape(line.from)}"][data-to="${CSS.escape(line.to)}"]`);
      if (!path) {
        console.error(`replay: the figure has no line from ${from.id} to ${to.id}`);
        return;
      }
      const c = make("div", "chip");
      c.append(make("span", "", "output"));
      world.append(c);
      flying.push({ c, path, len: path.getTotalLength(), p: 0 });
    },
    // 札を dt（実時間）× speed だけ進める。渡り終えた札は消す。札の字は、倍率によらず同じ大きさに見せる
    flight(dt: number, speed: number) {
      flying = flying.filter((f) => {
        f.p += (dt * speed) / PLAY.flightMs;
        if (f.p >= 1) {
          f.c.remove();
          return false;
        }
        const pt = f.path.getPointAtLength(f.len * f.p);
        const at = onWorld(pt);
        f.c.style.left = `${at.x}px`;
        f.c.style.top = `${at.y}px`;
        f.c.style.fontSize = `${CHIP_PX / k()}px`;
        return true;
      });
    },
    // 札を全部消す（時刻を戻したときと、再生でなく飛んだとき）
    clear() {
      for (const f of flying) f.c.remove();
      flying = [];
    },
  };
};
