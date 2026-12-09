// 流れの図の HTML 版の、ページの中のスクリプト。ブラウザの中で動く。engine/figure/figure.ts が、この関数を字にして、HTML の script に埋める（別のファイルとしては配らない。HTML は 1 枚で完結させる）。
// ここに書く訳: 文字列の中に書くと、整形も、静的検査も、型の検査も当たらないため。関数の外の物（読み込んだ物、このファイルのほかの値）は、字にしたときに付いて来ないので、使わない。
// 題名と下の帯は画面に固定で、動くのは図だけ。図をつかむかホイールで動かす、Ctrl 付きのホイールと下のボタンで拡大と縮小をする、
// 開いたときは、題名の下から下の帯の上までに全体が入る大きさにする、カードを押すと文を開く。つかんで動かした直後の押しは、カードを開かない。
// 入れた日: 2026-12-10
// 外す条件: 流れの図（figure.ts）を外すとき。
export function viewer(): void {
  // ページに必ず在る物を取る。無ければ、図を作る側（figure.ts）とずれているので、その名前で止める。
  const need = <T extends Element>(root: ParentNode, selector: string): T => {
    const found = root.querySelector<T>(selector);
    if (found === null) throw new Error(`流れの図: ${selector} が無い`);
    return found;
  };
  const stage = need<HTMLElement>(document, "#stage");
  const svg = need<SVGSVGElement>(stage, "svg");
  const W = svg.width.baseVal.value;
  const H = svg.height.baseVal.value;
  let k = 1;
  let x = 0;
  let y = 0;
  let moved = false;
  let from: { x: number; y: number; sx: number; sy: number } | null = null;
  let touched = false; // 見る人が図を動かしたか
  const rate = need<HTMLElement>(document, '[data-zoom="one"]'); // 今の倍率を出すボタン。押すと 100% に戻る
  const put = () => {
    svg.style.transform = `translate(${x}px,${y}px) scale(${k})`;
    rate.textContent = `${Math.round(k * 100)}%`;
  };
  const zoom = (to: number, cx: number, cy: number) => {
    touched = true;
    const n = Math.min(4, Math.max(0.1, to));
    x = cx - ((cx - x) * n) / k;
    y = cy - ((cy - y) * n) / k;
    k = n;
    put();
  };
  // 題名の下から下の帯の上までに、全体が入る大きさにする。上限は 100%。
  const fit = () => {
    const top = need(document, ".top").getBoundingClientRect().bottom;
    const room = need(document, ".zoom").getBoundingClientRect().top - top;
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
  document.addEventListener("pointermove", (e) => {
    if (from === null) return;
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
    document.addEventListener(end, () => {
      from = null;
      stage.classList.remove("drag");
    });
  const act: Record<string, () => void> = {
    in: () => zoom(k * 1.25, stage.clientWidth / 2, stage.clientHeight / 2),
    out: () => zoom(k / 1.25, stage.clientWidth / 2, stage.clientHeight / 2),
    fit,
    one: () => zoom(1, stage.clientWidth / 2, stage.clientHeight / 2),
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
  const order = [...svg.querySelectorAll("a")].map((a) => (a.getAttribute("href") ?? "").slice(1));
  for (const [i, a] of [...svg.querySelectorAll("a")].entries())
    a.addEventListener("click", (e) => {
      e.preventDefault();
      if (moved) {
        moved = false;
        return;
      }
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
  // 図の入れ物の大きさが変わったら、見る人が図を動かしていなければ、全体が入る大きさに合わせ直す。窓の resize ではなく、入れ物そのものを見る。
  // HTML のビューアには、開いた瞬間に大きさが決まっておらず、後から決まっても窓の resize が来ない物があるため（見え始めたときにも 1 度呼ばれる）。
  new ResizeObserver(() => {
    if (!touched) fit();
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
}
