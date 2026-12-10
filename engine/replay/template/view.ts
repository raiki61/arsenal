// 実行の再生のページの、描く所。部品（図は map.ts、一覧は roster.ts、会話の列は thread.ts、下の時間の線は lanes.ts）を置き、再生の状態（player.ts の Player）を読んで描く。
// 再生の状態は変えない。持つのは、会話の列にいま描いてあるステップ（drawn）だけで、Player.shown と違えば作り直す。
// 会話の列は、見せているステップを替えたときに作り直し、時刻が進んだときは、出た出来事を足す（arrive）。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import type { Item } from "../timeline";
import { lanes } from "./lanes";
import { map } from "./map";
import { make } from "./message";
import type { Arrival, Player } from "./player";
import { roster } from "./roster";
import { arrived, type Data, followState, hands, over, type Played, pill, playLabel, spokenAt, stateText } from "./state";
import { Thread } from "./thread";
import { notYet } from "./words";

export const need = <T extends Element>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (found === null) throw new Error(`replay: ${selector} is missing`);
  return found;
};
const FOLLOW = {
  on: ["Following the run", "On: shows the running step and keeps its newest message in view. Click to stop; picking a step also stops it."],
  paused: ["Resume following", "Paused because you scrolled up. Click to go back to the running step and its newest message."],
  off: ["Follow the run", "Off. Click to show the running step and keep its newest message in view."],
  over: ["Run finished", "The run has finished. Use Restart or the timeline to watch it again."],
} as const;

// 部品を置く。on は、読み手の操作を受ける物: pick は、図の箱か一覧の行でステップを選んだとき（byMouse は、マウスで押したか）、hover は、マウスが乗ったときと離れたとき、seek は、時間の線を押した所の縮めた時刻、follow は、まだ何も出ていないステップの「Follow the run」を押したとき
export function view(
  player: Player,
  data: Data,
  clock: (ms: number) => string,
  on: { pick: (n: Played, byMouse: boolean) => void; hover: (n: Played | null) => void; seek: (v: number) => void; follow: () => void },
) {
  const thread = new Thread(need<HTMLElement>("#thread"), need<HTMLElement>("#jump"), need<HTMLElement>("#newer"), clock);
  let drawn: Played | null = null; // 会話の列に描いてあるステップ
  const left = need<HTMLElement>("#left");
  const ids = player.steps.map((n) => n.id);
  const pick = (id: string | null, byMouse: boolean) => {
    const n = player.find(id);
    if (n !== null) on.pick(n, byMouse);
  };
  const hover = (id: string | null) => on.hover(player.find(id));
  const { timeline } = data;
  const figure = map(need<HTMLElement>("#stage"), data.figure, ids, { pick: (id) => pick(id, false), hover });
  const rows = roster(need<HTMLElement>("#roster"), ids, { pick, hover });
  const line = lanes({ lanes: need("#lanes"), past: need("#past"), headline: need("#headline"), clock: need("#clock") }, player.steps, player.paced, timeline.total, clock, on.seek);
  const out = { state: need("#tState"), live: need("#live"), cost: need("#cost"), name: need("#tName") };
  const buttons = {
    play: need<HTMLButtonElement>("#play"),
    follow: need<HTMLButtonElement>("#follow"),
    // 見ているステップの、次か前の通。済んだステップでは、時刻を変えず、会話の中の位置で探す。動いているステップでは、次か前の発言の時刻
    moves: [
      { dir: 1 as const, b: need<HTMLButtonElement>("#next"), none: ["No later message in", "This is the last message of"] },
      { dir: -1 as const, b: need<HTMLButtonElement>("#prev"), none: ["No earlier message in", "This is the first message of"] },
    ].map((x) => ({ ...x, tip: x.b.title })),
    speeds: [...document.querySelectorAll<HTMLElement>("[data-sp]")], // 再生の速さ
  };
  // 変わらない見出し: 実行の名前、終わりの状態、失敗の字、始めた時刻
  need("#title").textContent = timeline.workflow;
  need("#status").textContent = timeline.status;
  need("#status").classList.toggle("bad", timeline.status === "failed" || timeline.status === "cancelled");
  need("#failure").textContent = timeline.failure ?? "";
  need("#when").textContent = `started ${timeline.started.replace("T", " ").replace(/\.\d+Z$/, " UTC")}`;
  // 図の欄に使える大きさ: 左の欄の幅と、左の欄の高さから一覧の行の高さと、一覧の上下の余白と線の分（試作の値）を引いた物
  const room = () => ({ w: left.clientWidth, h: left.clientHeight - rows.height() - 14 });

  // n の i 番目に出た出来事 it を、会話の列に足す
  const put = (n: Played, i: number, it: Item, fresh: boolean) =>
    thread.put(
      n,
      it,
      n.seen[i - 1],
      fresh,
      player.receivers(n).map((x) => x.id),
    );
  // 会話の列を、ステップ n で作り直す。まだ何も出ていなければ、いつ始まるかと、入力がいくつ届いたかを、列の真ん中に出す
  const show = (n: Played) => {
    drawn = n;
    thread.clear();
    out.name.textContent = n.id;
    for (const [i, it] of n.seen.entries()) put(n, i, it, false);
    if (n.seen.length === 0) {
      const h = make("div", "hint");
      h.append(notYet(n.id, "from" in n ? n.from : undefined, arrived(n, player.T, player.byId), n.deps.length, clock));
      if (!player.follow) {
        const a = make("button", "linkish", "Follow the run");
        a.onclick = on.follow;
        h.append(a);
      }
      thread.hint(h);
    }
    thread.toBottom();
    line.select(n.id);
  };
  // 出た出来事を描く。一番下に居る読み手だけを、新しい通へ送る。上へ戻して読んでいる人は動かさず、「↓ Newest」を出す（読んでいる所から引きはがすと、読めなかった）
  // Follow で見ている AI が答えたら、答えの頭に合わせる（済んだ後、答えを PLAY.holdMs だけ見せる）。再生の中で答えか出力が出たら、渡す先へ、線の上を札が渡る
  const arrive = ({ n, it, i }: Arrival, fresh: boolean) => {
    if (hands(it) && fresh && player.playing) for (const to of player.receivers(n)) figure.fly(n.id, to.id);
    if (drawn !== n) return;
    const was = thread.pinned;
    const node = put(n, i, it, fresh);
    if (was && player.follow && fresh && it.k === "answer") {
      thread.align(node);
      thread.flash(node);
    } else if (was) thread.toBottom();
    else if (fresh) thread.newer();
  };

  const drawFollow = () => {
    const st = followState(player.T, timeline.total, player.follow, player.paused);
    buttons.follow.disabled = st === "over";
    buttons.follow.className = `b${st === "on" || st === "paused" ? ` ${st}` : ""}`;
    [buttons.follow.textContent, buttons.follow.title] = FOLLOW[st];
  };
  const drawHeader = () => {
    const { shown, T } = player;
    // 止めているときに、見ているステップに、まだ出ていない出来事があれば、いつまでを出しているかを書く
    out.state.textContent =
      shown === null ? "" : `${stateText(shown, T, clock)}${!player.playing && shown.items.some((it) => it.t > T) ? `  ·  paused at +${clock(T)}, later messages not shown yet` : ""}`;
    out.live.textContent = String(player.steps.filter((n) => n.mode === "run").length);
    out.cost.textContent = timeline.cost !== undefined && T >= timeline.total ? `$${timeline.cost.toFixed(2)}` : "—";
    thread.retime(T);
    drawFollow();
  };
  // 描く: 図、一覧、右の列の見出しと上の帯、Follow のボタン、下の時間の線。見せるステップが、会話の列に描いてあるステップと違えば、先に作り直す
  const paint = () => {
    if (player.shown !== null && player.shown !== drawn) show(player.shown);
    const { T } = player;
    for (const n of player.steps) {
      const sel = n === player.shown;
      const ready = arrived(n, T, player.byId);
      figure.paint(n.id, { mode: n.mode, sel, hot: n === player.hover, pill: pill(n, T, clock, ready), got: ready > 0 });
      rows.draw(n.id, { mode: n.mode, kind: n.kind, line: n.line, state: stateText(n, T, clock), sel, hov: n === player.hover });
    }
    figure.place();
    drawHeader();
    line.draw(T, player.V);
  };
  // 再生のボタンの字は、動かした後にも直す（終わりから戻したのに Restart のままだった）。‹ msg と msg › は、行く先が無ければ押せなくする
  const label = () => {
    buttons.play.textContent = playLabel(player.playing, player.V, player.paced.VT);
    for (const b of buttons.speeds) b.classList.toggle("on", Number(b.dataset.sp) === player.speed);
    const { shown } = player;
    const fin = over(shown);
    for (const { dir, b, none, tip } of buttons.moves) {
      b.disabled = fin ? thread.neighbour(dir) === undefined : spokenAt(shown?.items ?? [], player.T, dir) === undefined;
      b.title = b.disabled ? `${none[fin ? 0 : 1]} ${shown?.id ?? "this step"}` : tip;
    }
  };
  // 時刻を動かして出た出来事を描く。back は、時刻を戻したか（図の札と会話の列を空にしてから、出た出来事を足し直す。会話の列は、次に描くときに作り直す）
  const moved = ({ back, arrived: list }: ReturnType<Player["seek"]>, fresh: boolean) => {
    if (back) {
      figure.clear();
      thread.clear();
      drawn = null;
    }
    for (const a of list) arrive(a, fresh && !back);
  };
  // 欄の大きさが変わったら、読み手が図を動かしていなければ、図を全体が入る値に合わせ直し、時間の線の札も合わせ直す（ページを開いたときは、ビューアがまだ大きさを持たないことがある）
  new ResizeObserver(() => {
    figure.refit(room());
    line.fit();
  }).observe(left);
  // 読み手がステップ n を選んだ後に描く。動いていないステップなら、ワークフローが使った答え（スクリプトなら出力）の頭に着く
  const picked = (n: Played) => {
    show(n);
    paint();
    label();
    if (thread.answerAt !== undefined && n.mode !== "run") thread.land(thread.answerAt);
    thread.here();
  };
  // 着いた通 node の頭に合わせ、一瞬だけ光らせる（次か前の通へ飛んだとき）
  const land = (node: Element | undefined) => {
    if (node === undefined) return;
    thread.land(node);
    thread.flash(node);
  };
  return {
    land,
    thread,
    buttons,
    picked,
    paint,
    label,
    drawFollow,
    moved,
    // 図を全体が入る値にする
    fit: () => figure.fit(room()),
    flight: (dt: number) => figure.flight(dt, player.speed),
  };
}
