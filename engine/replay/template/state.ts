// 実行の再生のページの、時刻とステップの状態の計算。画面（DOM）に触らない。
// 再生は時刻に比例させず、出来事ごとに進める。記録の無い間は縮め、発言の所では字数に応じて止まる。縮めた時刻を V、実行の時刻を T と呼ぶ。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import { type Edge, inside, outward, RETURNS, type Stage } from "../../figure/stage";
import type { Item, Step, Timeline } from "../timeline";
import { span } from "./words";

// ページに埋めるデータ。ページを作る側が JSON にして埋め、ページの中のスクリプトが読む。figure は、流れの図の描く図（カードの中身と位置。描くのはページの中）
export type Data = { timeline: Timeline; figure: Stage };

// ---- 再生の速さ。1 か所にまとめる ----
export const PLAY = {
  maxGapMs: 2500, // 記録の無い間は、長くてもこれだけにして流す
  readBaseMs: 1200, // 発言の所で、これだけ止まり、
  readPerCharMs: 1.2, // 字数 1 つにつき、これだけ足す。上限は
  readMaxMs: 5000,
  flightMs: 1400, // 出力が線を渡る時間（1×）
  squeezedLabelMs: 20000, // これより長く縮めた間には、帯に印を付ける
  holdMs: 3500, // 追っているステップが再生の中で済んだら、答えを、これだけ（実時間）見せてから次へ移る
};

// 時刻は 分:秒 で出す。10 秒に満たない実行は、分:秒 では全部が 00:00 になるので、秒を小数 1 桁で出す（失敗した実行は 0.125 秒だった）
export const clockOf = (total: number) => (ms: number) => {
  if (total < 10000) return `${(Math.max(0, ms) / 1000).toFixed(1)}s`;
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

// ---- 時刻: 時計ではなく出来事ごとに進める。marks は出来事とステップの始まりと終わりの時刻、vAt は、その縮めた時刻 ----
export function pace(steps: Step[], total: number) {
  const items = steps.flatMap((n) => n.items);
  const marks = [...new Set([0, total, ...items.map((it) => it.t), ...steps.flatMap((n) => (n.state === "waiting" ? [] : "to" in n ? [n.from, n.to] : [n.from]))])].sort((a, b) => a - b);
  const dwell = dwellAt(items);
  const vAt = [0];
  for (let i = 1; i < marks.length; i++) vAt.push((vAt[i - 1] ?? 0) + Math.min((marks[i] ?? 0) - (marks[i - 1] ?? 0), PLAY.maxGapMs) + (dwell.get(marks[i - 1] ?? 0) ?? 0));
  const VT = Math.max(1, vAt.at(-1) ?? 1);
  return { VT, toV: (t: number) => lerp(marks, vAt, t), toT: (v: number) => lerp(vAt, marks, v), squeezed: squeezedOf(marks, vAt, VT) };
}
// 発言の所で止まる長さ（時刻ごと。同じ時刻に発言が重なれば、長いほう）
const dwellAt = (items: Item[]) => {
  const dwell = new Map<number, number>();
  for (const it of items)
    if (it.k === "say" || it.k === "reply" || it.k === "answer")
      dwell.set(it.t, Math.max(dwell.get(it.t) ?? 0, Math.min(PLAY.readMaxMs, PLAY.readBaseMs + JSON.stringify(it).length * PLAY.readPerCharMs)));
  return dwell;
};
// xs と ys の対応の、x での値（間は直線で結ぶ）
const lerp = (xs: number[], ys: number[], x: number) => {
  if (xs.length < 2) return ys[0] ?? 0;
  let i = 1;
  while (i < xs.length - 1 && (xs[i] ?? 0) < x) i++;
  const [a, b, ya, yb] = [xs[i - 1] ?? 0, xs[i] ?? 0, ys[i - 1] ?? 0, ys[i] ?? 0];
  return b === a ? yb : ya + (yb - ya) * Math.min(1, Math.max(0, (x - a) / (b - a)));
};
// 縮めた間のうち、PLAY.squeezedLabelMs より長い物。at は、帯の左からの位置（%）、ms は、縮める前の長さ
const squeezedOf = (marks: number[], vAt: number[], VT: number) => {
  const squeezed: { at: number; ms: number }[] = [];
  for (let i = 1; i < marks.length; i++) {
    const gap = (marks[i] ?? 0) - (marks[i - 1] ?? 0);
    if (gap > PLAY.squeezedLabelMs) squeezed.push({ at: (((vAt[i - 1] ?? 0) + ((vAt[i] ?? 0) - (vAt[i - 1] ?? 0)) / 2) / VT) * 100, ms: gap });
  }
  return squeezed;
};

// ---- ステップの、時刻から決まる状態 ----
export type Mode = "wait" | "run" | "done" | "fail" | "skip";
// 受け取るステップへ渡す答えと出力（使わなかった答えは入らない。見分けるのは hands）
export type Out = Extract<Item, { k: "out" }> | (Extract<Item, { k: "answer" }> & { used?: true });
// ステップ 1 つの、記録（Step）に再生の状態を足した物
export type Played = Step & {
  seen: Item[]; // いまの時刻までに出た出来事
  line: string; // 一覧の行の、最後の出来事
  mode: Mode;
  settled: boolean; // 追っているときに、済んだのを見届けたか（見届けたら、答えを見せて止まるのを、もうしない）
};
export const modeOf = (n: Step, T: number): Mode => {
  if (n.state === "waiting" || T < n.from) return "wait";
  if (n.state === "skipped") return "skip";
  if (n.state === "running" || T < n.to) return "run";
  return n.state === "failed" ? "fail" : "done";
};
// 動き出してから時刻 T までの長さ（済んだステップは、かかった長さ）。記録にまだ出ていないステップは 0
const elapsed = (n: Step, T: number) => (n.state === "waiting" ? 0 : ("to" in n ? Math.min(T, n.to) : T) - n.from);
// 受け取るステップへ渡す出来事か: スクリプトの出力と、ワークフローが使わなかった（used が false）と決まっていない AI の答え。
// 渡す物かは、ここだけで決める（図の上を渡る札、届いた入力の数、会話の列の「渡した先」と答えの札の色、ステップを選んだときに着く答え）。枠の中の箱の、どの回の物がどの箱へ渡ったかは、下の handedOver が決める
export const hands = (it: Item): it is Out => it.k === "out" || (it.k === "answer" && it.used !== false);
// 失敗したステップは、何も渡していない（渡した先を書かず、入力が届いた数に数えず、線の上も渡らない）
export const delivers = (n: Step) => n.state !== "failed";
// from を囲む枠（外から順の id）と、そのうち、to も囲む物の数
const around = (from: Step, to: string) => {
  const frames = from.loop === undefined ? [] : outward(from.loop).reverse();
  return { frames, shared: frames.filter((frame) => inside(to, frame)).length };
};
// outs（時刻の順）のうち、後の物に代わられない物
const unreplaced = (outs: Out[], replaces: (later: Out, it: Out) => boolean) => outs.filter((it, i) => !outs.slice(i + 1).some((later) => replaces(later, it)));
// from から to（ステップか、返す物の札〔RETURNS〕の id）へ渡った答えと出力（時刻の順）。会話の列の「渡した先」は、これで決める。
// from を囲む枠のどれも出ない物は、全部が渡る。枠を出る物は、後の物に代わられなかった物だけが渡る: 出る枠のうち、回が違う最初の枠が繰り返しなら、後の回の物が代わる（渡るのは最後の回の物。Archon の文書 guides/loop-nodes.md の on_exhausted と、
// engine/figure/figure.ts の placeLoop）。呼んだワークフロー（fan_out）なら、子の実行の全部の結果が 1 つの並びで渡るので、代わらない。to も囲む枠の回が違う物も、回ごとに渡るので、代わらない
export const handedOver = (from: Step, to: string): Out[] => {
  if (!delivers(from)) return [];
  const outs = from.items.filter(hands);
  const { frames, shared } = around(from, to);
  if (shared === frames.length) return outs;
  const replaces = (later: Out, it: Out) => {
    const apart = frames.findIndex((_, i) => later.rounds?.[i] !== it.rounds?.[i]);
    return apart === -1 || (apart >= shared && !from.called?.includes(frames[apart] ?? ""));
  };
  return unreplaced(outs, replaces);
};
// it が、from から to へ渡ったか
export const isHandedTo = (from: Step, to: string, it: Item) => hands(it) && handedOver(from, to).includes(it);
// it が、ワークフローの返した物として渡った答えか
export const returned = (n: Step, it: Item) => n.returns === true && isHandedTo(n, RETURNS, it);
// from から、それに依存する to へ、結果がそろった時点の物（時刻の順）。図の上を渡る札と、届いた入力の数は、どちらもこれで決める。
// 渡った物（handedOver）のうち、from と to の両方を囲む枠の同じ回の中で、時刻が最後の 1 つ（枠の中の枠から外の枠の中へなら、外の枠の回ごとに 1 つ。両方を囲む枠が無ければ、全部の回で 1 つ）。
// fan_out で呼んだワークフローの枠を出る物は、子の実行の数だけ渡るが、1 つの並びで渡るので、その並びがそろった最後の 1 つにする。枠を出ない物は、全部
export const deliveries = (from: Step, to: Step): Out[] => {
  const outs = handedOver(from, to.id);
  const { frames, shared } = around(from, to.id);
  if (shared === frames.length) return outs;
  const round = (it: Out) => (it.rounds ?? []).slice(0, shared).join("/");
  return unreplaced(outs, (later, it) => round(later) === round(it));
};
// from から to へ渡る物が通る、図の線（図の線 edges のうち、両端が、その箱か、それを囲む枠の物）。線の端を箱にするか枠にするかは図の側の決めなので、ここで決めない。無ければ undefined
export const lineOf = (edges: Edge[], from: Step, to: Step) => {
  const at = (step: Step, end: string) => step.id === end || inside(step.id, end);
  return edges.find((edge) => at(from, edge.from) && at(to, edge.to));
};
// 追っているときに見せるステップ: 見せているステップが動いていればそのまま。ほかは、動いている AI のステップ、動いているステップ、見せているステップ（待ちでなければ）、定義の順で最後の済んだステップ、最初のステップの順
export function followed(steps: Played[], shown: Played | null): Played | undefined {
  if (shown?.mode === "run") return shown;
  const run = steps.filter((n) => n.mode === "run");
  const ended = steps.filter(over);
  return run.find((n) => n.kind === "agent") ?? run[0] ?? (shown !== null && shown.mode !== "wait" ? shown : ended.at(-1)) ?? steps[0];
}
// 状態の字。一覧の行と右の列の見出しは stateText、図の箱の右上の札と、縮めた図の名前の札の下の行は pill（待っている間は「届いた入力の数/入力の数」、動いている間は経過の時間）
const mark = (n: Played) => (n.mode === "fail" ? "✕" : "✓");
export const stateText = (n: Played, T: number, clock: (ms: number) => string) =>
  n.mode === "wait" ? "waiting" : n.mode === "skip" ? "skipped" : n.mode === "run" ? `● ${clock(elapsed(n, T))}` : `${mark(n)} ${span(elapsed(n, T))}`;
// 入力の数は、依存するステップの数。届いたのは、そのうち、いまの時刻までに答えか出力を 1 度でも渡した物。
// 外の枠の回が替わっても、数え直さない。枠の中の箱が数を出すのは動き出す前だけで、最初の回から最後の回まで動いたままである。外の枠の回は並んで動くこともあり、数え直す時点が 1 つに決まらない
export const arrived = (n: Played, T: number, byId: Map<string, Played>) =>
  n.deps.filter((d) => {
    const from = byId.get(d);
    return from !== undefined && deliveries(from, n).some((it) => it.t <= T);
  }).length;
// ready は、届いた入力の数（arrived）
export const pill = (n: Played, T: number, clock: (ms: number) => string, ready: number) =>
  n.mode === "wait" ? `${ready}/${n.deps.length}` : n.mode === "run" ? clock(elapsed(n, T)) : n.mode === "skip" ? "skip" : mark(n);
// 次（1）か前（-1）
export type Dir = 1 | -1;
const SPOKEN = new Set<Item["k"]>(["say", "reply", "ask", "skill", "answer", "out", "prompt", "system", "error"]);
// 動いているステップで、次か前の発言の時刻（‹ msg と msg › の行き先）。前は、いま出ている最後の発言の、1 つ前
export const spokenAt = (items: Item[], T: number, dir: Dir) => {
  const ts = items.filter((it) => SPOKEN.has(it.k)).map((it) => it.t);
  if (dir > 0) return ts.find((x) => x > T);
  const at = ts.findLast((x) => x <= T) ?? T;
  return ts.findLast((x) => x < at - 1);
};
// 済んだ（か失敗した）ステップか。会話の中の位置で、次と前の通を探す
export const over = (n: Played | null) => n !== null && (n.mode === "done" || n.mode === "fail");
// Follow のボタンの状態: 追っている（on）、読み手が上へ戻して止めている（paused）、追っていない（off）、実行が済んだ（over）
export const followState = (T: number, total: number, follow: boolean, paused: boolean) => (T >= total ? "over" : !follow ? "off" : paused ? "paused" : "on");
// 種類 k の出来事が着いたときの、会話の列の送り方（列の送り方は、ここだけで決める）: 答えの頭に合わせる（align）、一番下へ送る（bottom）、「↓ Newest」を出す（newer）、動かさない（stay）。
// pinned は列が一番下にあるか、paused は Follow のまま読み手が列を一番下から動かしたか（main.ts）、fresh は再生か ‹ msg・msg › で着いたか（main.ts の seek）。
// Follow で見ている答えは、頭に合わせる（長い答えの頭が読めるように）。Follow の間は、頭に合わせて一番下でなくなっても、次の発言や道具の行で下へ送る（「↓ Newest」を出すだけにすると、Follow のまま止まって見えた。issue #192）。記録の無い間の行（wait）では送らない（答えのすぐ後に着き、答えの頭が読めなくなった）。
// 読み手が動かしたときは動かさず、新しい物が来たら「↓ Newest」を出す（読んでいる所から引きはがすと、読めなかった）
export const carry = (pinned: boolean, follow: boolean, paused: boolean, fresh: boolean, k: Item["k"]) => {
  if (pinned) return follow && fresh && k === "answer" ? "align" : "bottom";
  if (follow && !paused) return k === "answer" && fresh ? "align" : k === "wait" ? "stay" : "bottom";
  return fresh ? "newer" : "stay";
};
// 再生のボタンの字。終わりまで来たら、始めから見直す字にする
export const playLabel = (playing: boolean, V: number, VT: number) => (playing ? "❚❚ Pause" : V >= VT ? "↺ Restart" : "▶ Play");
