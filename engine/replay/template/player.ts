// 実行の再生のページの、再生の状態。画面（DOM）に触らない。
// いまの時刻、再生中か、見せているステップ、追従しているか、ステップごとの出た出来事と状態を、ここに 1 か所で持つ。画面（view.ts）は、ここを読んで描き、操作（main.ts）は、ここを変えてから描かせる。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import type { Item, Step } from "../timeline";
import { delivers, followed, handedOver, modeOf, over, PLAY, type Played, pace } from "./state";
import { summary } from "./words";

// 時刻を動かして出た出来事 1 つ。i は、そのステップの出た出来事（seen）の中の位置
export type Arrival = { n: Played; it: Item; i: number };

// 動いても待ってもいない（済んだ、失敗した、飛ばされた）
const ended = (n: Played) => over(n) || n.mode === "skip";

export class Player {
  T = 0; // 実行の時刻
  V = 0; // 縮めた時刻
  playing = false;
  speed = 2;
  shown: Played | null = null; // 会話の列に見せているステップ
  hover: Played | null = null; // 一覧の行か図の名前の札の上にマウスがあるステップ。行と図の箱の両方を光らせる
  follow = true;
  paused = false; // Follow のまま、読み手が上へ戻して読んでいる間。ステップを移らない
  holdUntil = 0; // 追っているステップが済んだ後、答えを見せている間の終わり（実時間）
  readonly steps: Played[];
  readonly byId: Map<string, Played>;
  readonly paced: ReturnType<typeof pace>;
  private readonly queue: { n: Played; it: Item }[]; // 全部のステップの出来事を、時刻の順に
  private applied = 0; // queue のうち、出した出来事の数
  private readonly to: Map<Played, Played[]>; // ステップごとの、答えか出力を受け取るステップ（どの回の物が渡るかは handedTo。失敗したステップは、何も渡していない）

  constructor(steps: Step[], total: number) {
    this.steps = steps.map((s) => ({ ...s, seen: [], line: "", mode: "wait" as const, settled: false }));
    this.byId = new Map(this.steps.map((n) => [n.id, n]));
    this.queue = this.steps.flatMap((n) => n.items.map((it) => ({ n, it }))).sort((a, b) => a.it.t - b.it.t);
    this.paced = pace(steps, total);
    this.to = new Map(this.steps.map((n) => [n, delivers(n) ? this.steps.filter((x) => x.deps.includes(n.id)) : []]));
  }
  // id のステップ。無ければ null
  find(id: string | null) {
    return id === null ? null : (this.byId.get(id) ?? null);
  }
  // n の答えか出力を受け取るステップ
  receivers(n: Played) {
    return this.to.get(n) ?? [];
  }
  // n の出来事 it を渡した先のステップ（渡っていない物は空）
  handedTo(n: Played, it: Item) {
    return this.receivers(n).filter((to) => handedOver(n, to.id).some((x) => x === it));
  }
  // 時刻を、縮めた時刻 to に動かし、出た出来事を、出た順に返す。back は、時刻を戻したか（戻したら、出た出来事を空にしてから足し直す）。
  // fresh は、再生と ‹ msg・msg › で進めたか。ほか（開いたとき、読み手が帯で飛んだとき）は、飛んだ先の時刻で済んでいるステップの、答えを見せて止まるのを省く
  seek(to: number, fresh: boolean): { back: boolean; arrived: Arrival[] } {
    const v = Math.max(0, Math.min(this.paced.VT, to));
    const t = this.paced.toT(v);
    const back = t < this.T;
    if (back) {
      this.applied = 0;
      for (const n of this.steps) {
        n.seen = [];
        n.line = "";
        n.settled = false;
      }
    }
    if (!fresh) for (const n of this.steps) n.settled = "to" in n && n.to <= t;
    if (back || !fresh) this.holdUntil = 0;
    this.V = v;
    this.T = t;
    const arrived: Arrival[] = [];
    for (let q = this.queue[this.applied]; q !== undefined && q.it.t <= t; q = this.queue[++this.applied]) {
      q.n.seen.push(q.it);
      q.n.line = summary(q.n, q.it) ?? q.n.line;
      arrived.push({ ...q, i: q.n.seen.length - 1 });
    }
    return { back, arrived };
  }
  // いまの時刻で、ステップごとの状態を決め、追っているなら、見せるステップを決める。now は実時間。
  // 追って見ているステップが再生の中で済んだら、答えを PLAY.holdMs だけ見せてから移る
  update(now: number) {
    for (const n of this.steps) n.mode = modeOf(n, this.T);
    const { shown } = this;
    if (this.follow && shown !== null && ended(shown) && !shown.settled) this.settle(shown, this.playing ? now + PLAY.holdMs : 0);
    if (!this.follow || this.paused || now < this.holdUntil) return;
    this.shown = followed(this.steps, shown) ?? shown;
  }
  // 読み手がステップを選ぶ。追うのを止める
  pick(n: Played) {
    this.setFollow(false);
    this.shown = n;
  }
  // 追うかを替える。読み手が Follow を入れたときは、見ているステップが済んでいても、答えを見せて止まらずに移る
  setFollow(on: boolean) {
    this.follow = on;
    this.paused = false;
    const { shown } = this;
    if (on && shown !== null && ended(shown)) this.settle(shown, 0);
  }
  // 見ているステップが済んだのを見届け、答えを until（実時間）まで見せる
  private settle(n: Played, until: number) {
    n.settled = true;
    this.holdUntil = until;
  }
}
