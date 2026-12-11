// 実行の再生のページの、下の時間の線。ステップごとの棒、縮めた間の札、過ぎた所の地、いまの時刻の線と、時計の字。ブラウザの中で動く。
// 線を押すか引くと、その所の縮めた時刻を、使う側に渡す（時刻を動かすのは、使う側）。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import type { Step } from "../timeline";
import { make } from "./dom";
import type { pace } from "./state";
import { gapLabel, gapTitle } from "./words";

const GAP_PX = 6; // 縮めた間の札どうしに空ける幅
const EDGE_PX = 4; // 縮めた間の札を、帯の端から離す幅
const WRAP_SLACK_PX = 24; // 2 行に折り返す札の幅に足す余り（語の切れ目で折り返すので、半分の幅では 3 行になることがある）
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
  // 縮めた間の札。帯の右の 3 割にある札（end）は、点線の左へ字を出す
  const gaps = squeezed.map(({ at, ms }): Gap => {
    const end = at > 70;
    const g = make("div", end ? "squeeze end" : "squeeze");
    if (end) g.style.right = `${100 - at}%`;
    else g.style.left = `${at}%`;
    g.title = gapTitle(ms);
    const label = make("span", "gap-words");
    g.append(label);
    el.lanes.append(g);
    return { g, label, ms, end };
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
    // 縮めた間の札を、帯の幅に合わせて置き直す
    fit: () => fitGaps(el.lanes, gaps),
  };
}

type Gap = { g: HTMLElement; label: HTMLElement; ms: number; end: boolean };
// 縮めた間の札を置く。左から順に、帯からはみ出るなら短い字にし、それでも左の札に当たるなら、左の札にまとめる（まとめた札が、さらに左に当たる間は続ける）。札が帯の右寄りに集まる実行で、字が重なって読めなかったため（issue #101）。
// まとめた札の字は 1 つの点線にだけ出す（最後が右寄せ（end）ならその点線、でなければ最初の点線）。点線は全部残す。字の幅は、置いた後に測るしかない
function fitGaps(lanes: HTMLElement, gaps: Gap[]) {
  const L = lanes.getBoundingClientRect();
  const groups: Gap[][] = [];
  const hits = (a: DOMRect, b: DOMRect | undefined) => b !== undefined && a.left < b.right + GAP_PX && b.left < a.right + GAP_PX;
  for (const gap of gaps) {
    let group = [gap];
    let r = showGroup(group, L);
    while (r !== undefined && groups.length > 0 && hits(r, showGroup(groups[groups.length - 1] ?? [], L))) {
      group = [...(groups.pop() ?? []), ...group];
      r = showGroup(group, L);
    }
    groups.push(group);
  }
}
// まとめた札 1 枚の字を出し、その矩形を返す。2 つ以上をまとめた札は、点線の近くに置くため、2 行に折り返す。帯（L）からはみ出るなら短い字にする
function showGroup(group: Gap[], L: DOMRect): DOMRect | undefined {
  for (const { label } of group) {
    label.textContent = "";
    label.style.width = "";
    label.style.whiteSpace = "";
  }
  const last = group[group.length - 1];
  const first = group[0];
  if (last === undefined || first === undefined) return undefined;
  const { label } = last.end ? last : first;
  const words = gapLabel(group.map((x) => x.ms));
  const put = (text: string) => {
    label.textContent = text;
    label.style.width = "";
    label.style.whiteSpace = "";
    if (group.length > 1) {
      label.style.width = `${Math.ceil(label.getBoundingClientRect().width / 2) + WRAP_SLACK_PX}px`;
      label.style.whiteSpace = "normal";
    }
    return label.getBoundingClientRect();
  };
  const r = put(words.full);
  if (r.left >= L.left + EDGE_PX && r.right <= L.right - EDGE_PX) return r;
  return put(words.short);
}
