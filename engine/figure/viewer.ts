// 流れの図の HTML 版の、ページの中のスクリプト。ブラウザの中で動く。engine/figure/figure.ts が、読む物と一緒に 1 つにまとめて、HTML の script に入れる（別のファイルとしては配らない。HTML は 1 枚で完結させる）。
// 題名と下の帯は画面に固定で、動くのは図だけ。図を動かす所と、拡大と縮小をする所は、部品（panzoom.ts）に任せ、ここは、このページの値と、下の帯のボタンをつなぐ。
// 開いたときと、図の入れ物の大きさが変わったときは（見る人が動かしていなければ）、題名の下から下の帯の上までの真ん中に、全体が入る大きさにする（上限は 100%）。カードを押すと文を開く。
// 入れた日: 2026-12-10
// 外す条件: 流れの図（figure.ts）を外すとき。
import { type Fit, fitView, panZoom, READABLE } from "./panzoom";

const FIT: Fit = { most: 1, margin: 0, above: 0.5 }; // 全体が入る値は 100% まで。周りの余白は図（SVG）が持つので空けない

// ページに必ず在る物を取る。無ければ、図を作る側（figure.ts）とずれているので、その名前で止める。
const need = <T extends Element>(root: ParentNode, selector: string): T => {
  const found = root.querySelector<T>(selector);
  if (found === null) throw new Error(`流れの図: ${selector} が無い`);
  return found;
};
const stage = need<HTMLElement>(document, "#stage");
const svg = need<SVGSVGElement>(stage, "svg");
const size = { w: svg.width.baseVal.value, h: svg.height.baseVal.value };
const rate = need<HTMLElement>(document, '[data-zoom="one"]'); // 今の倍率を出すボタン。押すと 100% に戻る
const zoom = panZoom(stage, svg, (view) => {
  rate.textContent = `${Math.round(view.k * 100)}%`;
});
// 題名の下から下の帯の上までに、全体が入る大きさにする。
const fit = () => {
  const top = need(document, ".top").getBoundingClientRect().bottom;
  const view = fitView({ x: 0, y: top, w: stage.clientWidth, h: need(document, ".zoom").getBoundingClientRect().top - top }, size, FIT);
  if (view !== undefined) zoom.fit(view);
};
// 開いたときの形。全体が入る倍率が READABLE より小さいと、カードの字が読めない（幅 900 で 34%）ので、READABLE の倍率で、図の左上を画面の左上に置く（真ん中に寄せると、幅 900 で左の段のカードが半分切れた）。全体は、Fit のボタンで見る
const opening = () => {
  const top = need(document, ".top").getBoundingClientRect().bottom;
  const room = { x: 0, y: top, w: stage.clientWidth, h: need(document, ".zoom").getBoundingClientRect().top - top };
  const view = fitView(room, size, FIT);
  if (view === undefined) return;
  if (view.k >= READABLE) return zoom.fit(view);
  zoom.fit({ k: READABLE, ox: 16, oy: top + 16 }); // 左端の段を切らない。図の頭の開始の札は、上の段に入る
};
let shown = opening; // 見る人が図を動かしていないときに、大きさが変わったら合わせ直す形（開いたときの形か、Fit のボタンで選んだ全体）
const act: Record<string, () => void> = {
  in: () => zoom.zoom(zoom.view().k * 1.25),
  out: () => zoom.zoom(zoom.view().k / 1.25),
  fit: () => {
    shown = fit; // 大きさが変わっても、全体が入る大きさのままにする
    fit();
  },
  one: () => zoom.zoom(1),
};
for (const b of document.querySelectorAll<HTMLElement>("[data-zoom]")) b.addEventListener("click", () => act[b.dataset.zoom ?? ""]?.());
// 開いたら、本文に焦点を置く（閉じるボタンに置くと、読もうとして押す Space で閉じ、↓ と PageDown が効かない）。
const show = (d: HTMLDialogElement) => {
  d.showModal();
  need<HTMLElement>(d, "section").focus({ preventScroll: true });
};
const dialog = (id: string) => {
  const d = document.getElementById(id);
  if (!(d instanceof HTMLDialogElement)) throw new Error(`流れの図: 開く文 ${id} が無い`);
  return d;
};
// カードが開く文の名前。図の見た目の順（カードの並び）。
const links = [...svg.querySelectorAll("a")];
const order = links.map((a) => (a.getAttribute("href") ?? "").slice(1));
for (const [i, a] of links.entries())
  a.addEventListener("click", (e) => {
    e.preventDefault();
    show(dialog(order[i] ?? ""));
  });
// 開いた文から、隣のステップの文へ移る（← と →、見出しの ‹ と ›）。ステップが 1 つなら、ボタンは出さない。
const go = (d: HTMLDialogElement, by: number) => {
  const n = dialog(order[(order.indexOf(d.id) + by + order.length) % order.length] ?? "");
  if (n === d) return;
  d.close();
  show(n);
};
document.addEventListener("keydown", (e) => {
  const d = document.querySelector<HTMLDialogElement>("dialog[open]");
  if (d === null || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
  e.preventDefault();
  go(d, e.key === "ArrowRight" ? 1 : -1);
});
for (const b of document.querySelectorAll<HTMLElement>("[data-go]")) {
  b.hidden = order.length < 2;
  b.addEventListener("click", () => {
    const d = b.closest("dialog");
    if (d !== null) go(d, Number(b.dataset.go));
  });
}
// 図の入れ物の大きさが変わったら、見る人が図を動かしていなければ、いまの形（shown）に合わせ直す。窓の resize ではなく、入れ物そのものを見る。
// HTML のビューアには、開いた瞬間に大きさが決まっておらず、後から決まっても窓の resize が来ない物があるため（見え始めたときにも 1 度呼ばれる）。
new ResizeObserver(() => {
  if (!zoom.touched()) shown();
}).observe(stage);
// 箱に載せている間、その箱に出入りする線だけを濃くし、ほかを薄くする（線が多い図で、つながりを 1 本ずつ追える）。
const edges = [...svg.querySelectorAll<SVGElement>(".edge")];
for (const g of svg.querySelectorAll<SVGElement>("[data-node]")) {
  const mine = edges.filter((e) => e.dataset.from === g.dataset.node || e.dataset.to === g.dataset.node);
  g.addEventListener("pointerenter", () => {
    svg.classList.add("lit");
    for (const e of mine) e.classList.add("on");
  });
  g.addEventListener("pointerleave", () => {
    svg.classList.remove("lit");
    for (const e of mine) e.classList.remove("on");
  });
}
// 開いた文は、ダイアログの外（暗い所）で押して離すと閉じる。中で押し始めた押し（字をなぞって選び、外で離した物を含む）では閉じない。
// ダイアログの余白は 0 なので、ダイアログ自身に届く押しは、ふつうは暗い所の物。念のため、枠の外かを位置でも見る（枠の線の上の押しでは閉じない）。
const outside = (d: HTMLElement, e: MouseEvent) => {
  const r = d.getBoundingClientRect();
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
};
for (const d of document.querySelectorAll("dialog")) {
  let down = false;
  d.addEventListener("pointerdown", (e) => {
    down = e.target === d && outside(d, e);
  });
  d.addEventListener("click", (e) => {
    if (down && e.target === d && outside(d, e)) d.close();
    down = false;
  });
}
fit();
