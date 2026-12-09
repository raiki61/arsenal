// 流れの図の HTML 版の、ページの中のスクリプト。engine/figure/figure.ts が読んで、HTML の script に埋める（別のファイルとしては配らない。HTML は 1 枚で完結させる）。
// 題名と下の帯は画面に固定で、動くのは図だけ。図をつかむかホイールで動かす、Ctrl 付きのホイールと下のボタンで拡大と縮小をする、
// 開いたときは、題名の下から下の帯の上までに全体が入る大きさにする、カードを押すと文を開く。つかんで動かした直後の押しは、カードを開かない。
// 開いたら、本文に焦点を置く（閉じるボタンに置くと、読もうとして押す Space で閉じ、↓ と PageDown が効かない）。「全体」は、開いたときと同じく 100% を上限にする。
// 開いた文は、ダイアログの外（暗い所）で押して離すと閉じる。中で押し始めた押し（字をなぞって選び、外で離した物を含む）では閉じない。
const stage = document.getElementById("stage"),
  svg = stage.querySelector("svg");
const W = svg.width.baseVal.value,
  H = svg.height.baseVal.value;
let k = 1,
  x = 0,
  y = 0,
  moved = false,
  from = null,
  touched = false; // touched は、見る人が図を動かしたか
const rate = document.querySelector('[data-zoom="one"]'); // 今の倍率を出すボタン。押すと 100% に戻る
const put = () => {
  svg.style.transform = `translate(${x}px,${y}px) scale(${k})`;
  rate.textContent = `${Math.round(k * 100)}%`;
};
const zoom = (to, cx, cy) => {
  touched = true;
  const n = Math.min(4, Math.max(0.1, to));
  x = cx - ((cx - x) * n) / k;
  y = cy - ((cy - y) * n) / k;
  k = n;
  put();
};
const fit = () => {
  const top = document.querySelector(".top").getBoundingClientRect().bottom,
    room = document.querySelector(".zoom").getBoundingClientRect().top - top;
  k = Math.max(0.1, Math.min(1, stage.clientWidth / W, room / H));
  touched = false;
  x = (stage.clientWidth - W * k) / 2;
  y = top + Math.max(0, (room - H * k) / 2);
  put();
};
// ホイールとトラックパッドの 2 本指は、図を動かす。Ctrl か Cmd を押しながら（トラックパッドのつまむ動きも、Ctrl 付きで届く）は、カーソルの所を中心に拡大と縮小をする。図を描く道具の定番の割り当て。
stage.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) zoom(k * Math.exp(Math.max(-0.2, Math.min(0.2, -e.deltaY * 0.01))), e.clientX, e.clientY);
    else {
      touched = true;
      x -= e.deltaX;
      y -= e.deltaY;
      put();
    }
  },
  { passive: false },
);
stage.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  from = { x: e.clientX - x, y: e.clientY - y, sx: e.clientX, sy: e.clientY };
  moved = false;
});
addEventListener("pointermove", (e) => {
  if (!from) return;
  if (Math.abs(e.clientX - from.sx) + Math.abs(e.clientY - from.sy) > 4) {
    moved = true;
    stage.classList.add("drag");
  }
  if (moved) {
    touched = true;
    x = e.clientX - from.x;
    y = e.clientY - from.y;
    put();
  }
});
for (const end of ["pointerup", "pointercancel"])
  addEventListener(end, () => {
    from = null;
    stage.classList.remove("drag");
  });
const center = () => [stage.clientWidth / 2, stage.clientHeight / 2];
const act = { in: () => zoom(k * 1.25, ...center()), out: () => zoom(k / 1.25, ...center()), fit, one: () => zoom(1, ...center()) };
for (const b of document.querySelectorAll("[data-zoom]")) b.addEventListener("click", () => act[b.dataset.zoom]());
const show = (d) => {
  d.showModal();
  d.querySelector("section").focus({ preventScroll: true });
};
for (const a of svg.querySelectorAll("a"))
  a.addEventListener("click", (e) => {
    e.preventDefault();
    if (moved) {
      moved = false;
      return;
    }
    const d = document.getElementById(a.getAttribute("href").slice(1));
    if (d instanceof HTMLDialogElement) show(d);
  });
// 開いた文から、隣のステップの文へ移る（← と →、見出しの ‹ と ›）。順は、図の見た目の順（カードの並び）。ステップが 1 つなら、ボタンは出さない。
const order = [...svg.querySelectorAll("a")].map((a) => a.getAttribute("href").slice(1));
const go = (d, by) => {
  const n = document.getElementById(order[(order.indexOf(d.id) + by + order.length) % order.length]);
  if (n === d) return;
  d.close();
  show(n);
};
addEventListener("keydown", (e) => {
  const d = document.querySelector("dialog[open]");
  if (!d || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
  e.preventDefault();
  go(d, e.key === "ArrowRight" ? 1 : -1);
});
for (const b of document.querySelectorAll("[data-go]")) {
  b.hidden = order.length < 2;
  b.addEventListener("click", () => go(b.closest("dialog"), Number(b.dataset.go)));
}
// 図の入れ物の大きさが変わったら、見る人が図を動かしていなければ、全体が入る大きさに合わせ直す。窓の resize ではなく、入れ物そのものを見る。
// HTML のビューアには、開いた瞬間に大きさが決まっておらず、後から決まっても窓の resize が来ない物があるため（見え始めたときにも 1 度呼ばれる）。
new ResizeObserver(() => {
  if (!touched) fit();
}).observe(stage);
// 箱に載せている間、その箱に出入りする線だけを濃くし、ほかを薄くする（線が多い図で、つながりを 1 本ずつ追える）。
for (const g of svg.querySelectorAll("[data-node]")) {
  const mine = [...svg.querySelectorAll(".edge")].filter((e) => e.dataset.from === g.dataset.node || e.dataset.to === g.dataset.node);
  g.addEventListener("pointerenter", () => {
    svg.classList.add("lit");
    for (const e of mine) e.classList.add("on");
  });
  g.addEventListener("pointerleave", () => {
    svg.classList.remove("lit");
    for (const e of mine) e.classList.remove("on");
  });
}
// ダイアログの余白は 0 なので、ダイアログ自身に届く押しは、ふつうは暗い所の物。念のため、枠の外かを位置でも見る（枠の線の上の押しでは閉じない）。
const outside = (d, e) => {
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
