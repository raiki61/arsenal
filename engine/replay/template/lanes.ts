// 実行の再生のページの、下の時間の線。ステップごとの棒、縮めた間の札、過ぎた所の地、いまの時刻の線と、時計の字。ブラウザの中で動く。
// 線を押すか引くと、その所の縮めた時刻を、使う側に渡す（時刻を動かすのは、使う側）。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import type { Step } from "../timeline";
import { make } from "./message";
import type { pace } from "./state";
import { gapLabel } from "./words";

type Parts = { lanes: HTMLElement; past: HTMLElement; headline: HTMLElement; clock: HTMLElement };

// 時間の線を置く。steps は棒を引くステップ（始まっていない物は引かない）、paced は縮めた時刻（state.ts の pace）、seek は、押した所の縮めた時刻を受ける物
export function lanes(el: Parts, steps: Step[], paced: ReturnType<typeof pace>, total: number, clock: (ms: number) => string, seek: (v: number) => void) {
  const { VT, toV, squeezed } = paced;
  const bars = new Map<string, HTMLElement>();
  steps.forEach((n, i) => {
    if (n.state === "waiting") return;
    const [a, b] = [toV(n.from), toV("to" in n ? n.to : total)];
    const bar = make("div", "bar");
    bar.title = n.id;
    bar.style.cssText = `left:${(a / VT) * 100}%;width:max(3px,${((b - a) / VT) * 100}%);top:${5 + i * (38 / steps.length)}px`;
    el.lanes.append(bar);
    bars.set(n.id, bar);
  });
  // 縮めた間の札。帯の右の 3 割にある札は、点線の左へ字を出す
  const gaps = squeezed.map(({ at, ms }) => {
    const words = gapLabel(ms);
    const g = make("div", "gap", words.full);
    if (at > 70) {
      g.style.right = `${100 - at}%`;
      g.style.borderLeft = "0";
      g.style.borderRight = "1px dashed #cbd5e1";
      g.style.padding = "1px 3px 0 0";
    } else g.style.left = `${at}%`;
    g.title = words.title;
    el.lanes.append(g);
    return { g, ...words };
  });
  // 押すか引くと、その時刻へ
  let scrub = false;
  const scrubTo = (e: PointerEvent) => {
    const r = el.lanes.getBoundingClientRect();
    seek(((e.clientX - r.left) / r.width) * VT);
  };
  el.lanes.addEventListener("pointerdown", (e) => {
    scrub = true;
    el.lanes.setPointerCapture(e.pointerId);
    scrubTo(e);
  });
  el.lanes.addEventListener("pointermove", (e) => {
    if (scrub) scrubTo(e);
  });
  el.lanes.addEventListener("pointerup", () => {
    scrub = false;
  });
  return {
    // いまの時刻を描く。T は実行の時刻、V は縮めた時刻
    draw(T: number, V: number) {
      el.clock.textContent = `${clock(T)} / ${clock(total)}`;
      const p = `${(V / VT) * 100}%`;
      el.headline.style.left = p;
      el.past.style.width = p;
    },
    // 見せているステップの棒を、藍にする
    select(id: string | undefined) {
      for (const [at, bar] of bars) bar.classList.toggle("sel", at === id);
    },
    // 縮めた間の札の字が帯からはみ出るなら、短い字にする。字の幅は、置いた後に測るしかない
    fit() {
      const L = el.lanes.getBoundingClientRect();
      for (const { g, full, short } of gaps) {
        g.textContent = full;
        const r = g.getBoundingClientRect();
        if (r.left < L.left || r.right > L.right) g.textContent = short;
      }
    },
  };
}
