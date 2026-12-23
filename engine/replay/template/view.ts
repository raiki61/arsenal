// 実行の再生のページの、描く所。部品（図は map.ts、一覧は roster.ts、会話の列は thread.ts、下の時間の線は lanes.ts）を置き、再生の状態（player.ts の Player）を読んで描く。
// 再生の状態は変えない。持つのは、会話の列にいま描いてあるステップ（drawn）だけで、Player.shown と違えば作り直す。
// 会話の列は、見せているステップを替えたときに作り直し、時刻が進んだときは、出た出来事を足す（arrive）。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import type { Item } from "../timeline";
import { make, need } from "./dom";
import { lanes } from "./lanes";
import { map } from "./map";
import type { Arrival, Player } from "./player";
import { roster } from "./roster";
import { arrived, carry, crosses, type Data, followState, hands, over, type Played, pill, playLabel, spokenAt, stateText } from "./state";
import { Thread } from "./thread";
import { notYet } from "./words";

const MAP_MIN = 440; // 図の欄に残す高さ（px）。高さ 1000 の画面の左の欄の、およそ半分

const FOLLOW = {
  on: ["Following the run", "On: shows the running step and keeps its newest message in view. Click to stop; picking a step also stops it."],
  paused: ["Resume following", "Paused because you scrolled up. Click to go back to the running step and its newest message."],
  off: ["Follow the run", "Off. Click to show the running step and keep its newest message in view."],
  over: ["Run finished", "The run has finished. Use Restart or the timeline to watch it again."],
} as const;

// 読み手の操作を受ける物（view の頭の説明）
type On = { pick: (n: Played, byMouse: boolean) => void; hover: (n: Played | null) => void; seek: (v: number) => void; follow: () => void };
// 描く所が引く物: 再生の状態、部品、右の列の見出しの字の所、ボタン。drawn は、会話の列に描いてあるステップ（ここだけが変える）
type Screen = {
  player: Player;
  timeline: Data["timeline"];
  clock: (ms: number) => string;
  on: On;
  thread: Thread;
  figure: ReturnType<typeof map>;
  rows: ReturnType<typeof roster>;
  line: ReturnType<typeof lanes>;
  out: { state: Element; live: Element; cost: Element; name: Element };
  buttons: ReturnType<typeof controls>;
  drawn: Played | null;
};

// 部品を置く。on は、読み手の操作を受ける物: pick は、図の箱か一覧の行でステップを選んだとき（byMouse は、マウスで押したか）、hover は、マウスが乗ったときと離れたとき、seek は、時間の線を押した所の縮めた時刻、follow は、まだ何も出ていないステップの「Follow the run」を押したとき
export function view(player: Player, data: Data, clock: (ms: number) => string, on: On) {
  const thread = new Thread(need<HTMLElement>("#thread"), need<HTMLElement>("#jump"), need<HTMLElement>("#newer"), clock);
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
  const s: Screen = { player, timeline, clock, on, thread, figure, rows, line, out, buttons: controls(), drawn: null };
  heading(timeline);
  // 図の欄に使える大きさ: 左の欄の幅と、左の欄の高さから一覧の行の高さと、一覧の上下の余白と線の分（試作の値）を引いた物。
  // 一覧が長くても、図の欄に MAP_MIN は残し、入りきらない行は一覧の中でスクロールする（引くだけだと、40 行の実行で図の欄が 1px になった。issue #250）。低い窓では、一覧の側が無くならないように、半分ずつにする
  const room = () => ({ w: left.clientWidth, h: Math.max(left.clientHeight - rows.height() - 14, Math.min(MAP_MIN, left.clientHeight / 2)) });
  // 欄の大きさが変わったら、読み手が図を動かしていなければ、図を全体が入る値に合わせ直し、時間の線の札も合わせ直す（ページを開いたときは、ビューアがまだ大きさを持たないことがある）
  new ResizeObserver(() => {
    figure.refit(room());
    line.fit();
  }).observe(left);
  return {
    land: (node: Element | undefined) => land(s, node),
    thread,
    buttons: s.buttons,
    picked: (n: Played) => picked(s, n),
    paint: () => paint(s),
    label: () => label(s),
    drawFollow: () => drawFollow(s),
    moved: (r: ReturnType<Player["seek"]>, fresh: boolean) => moved(s, r, fresh),
    // 図を全体が入る値にする
    fit: () => figure.fit(room()),
    flight: (dt: number) => figure.flight(dt, player.speed),
  };
}
// 再生のボタン
const controls = () => ({
  play: need<HTMLButtonElement>("#play"),
  follow: need<HTMLButtonElement>("#follow"),
  // 見ているステップの、次か前の通。済んだステップでは、時刻を変えず、会話の中の位置で探す。動いているステップでは、次か前の発言の時刻
  moves: [
    { dir: 1 as const, b: need<HTMLButtonElement>("#next"), none: ["No later message in", "This is the last message of"] },
    { dir: -1 as const, b: need<HTMLButtonElement>("#prev"), none: ["No earlier message in", "This is the first message of"] },
  ].map((x) => ({ ...x, tip: x.b.title })),
  speeds: [...document.querySelectorAll<HTMLElement>("[data-sp]")], // 再生の速さ
});
// 変わらない見出し: 実行の名前、終わりの状態、失敗の字、始めた時刻
const heading = (timeline: Data["timeline"]) => {
  need("#title").textContent = timeline.workflow;
  const status = need("#status");
  status.textContent = timeline.status;
  status.classList.toggle("bad", timeline.status === "failed" || timeline.status === "cancelled");
  need("#failure").textContent = timeline.failure ?? "";
  need("#when").textContent = `started ${timeline.started.replace("T", " ").replace(/\.\d+Z$/, " UTC")}`;
};

// n の i 番目に出た出来事 it を、会話の列に足す
const put = (s: Screen, n: Played, i: number, it: Item, fresh: boolean) =>
  s.thread.put(
    n,
    it,
    n.seen[i - 1],
    fresh,
    s.player.receivers(n).map((x) => x.id),
  );
// 会話の列を、ステップ n で作り直す。まだ何も出ていなければ、いつ始まるかと、入力がいくつ届いたかを、列の真ん中に出す
const show = (s: Screen, n: Played) => {
  const { thread, player } = s;
  s.drawn = n;
  thread.clear();
  s.out.name.textContent = n.id;
  for (const [i, it] of n.seen.entries()) put(s, n, i, it, false);
  if (n.seen.length === 0) {
    const h = make("div", "hint");
    h.append(notYet(n.id, "from" in n ? n.from : undefined, arrived(n, player.T, player.byId), n.deps.length, s.clock));
    if (!player.follow) {
      const a = make("button", "linkish", "Follow the run");
      a.onclick = s.on.follow;
      h.append(a);
    }
    thread.hint(h);
  }
  thread.toBottom();
  s.line.select(n.id);
};
// 出た出来事を描く。列の送り方は、state.ts の carry が決める。再生の中で答えか出力が出たら、渡す先へ、線の上を札が渡る
const arrive = (s: Screen, { n, it, i }: Arrival, fresh: boolean) => {
  const { thread, player } = s;
  // 繰り返しの外へは、最後の回の物だけが渡る
  if (hands(it) && fresh && player.playing) for (const to of player.receivers(n)) if (!crosses(n, to) || it.t === n.lastAt) s.figure.fly(n, to);
  if (s.drawn !== n) return;
  const how = carry(thread.pinned, player.follow, player.paused, fresh, it.k);
  const node = put(s, n, i, it, fresh);
  if (how === "align") {
    thread.align(node);
    thread.flash(node);
  } else if (how === "bottom") thread.toBottom();
  else if (how === "newer") thread.newer();
};

const drawFollow = ({ player, timeline, buttons }: Screen) => {
  const st = followState(player.T, timeline.total, player.follow, player.paused);
  buttons.follow.disabled = st === "over";
  buttons.follow.className = `b${st === "on" || st === "paused" ? ` ${st}` : ""}`;
  [buttons.follow.textContent, buttons.follow.title] = FOLLOW[st];
};
const drawHeader = (s: Screen) => {
  const { player, timeline, clock, out } = s;
  const { shown, T } = player;
  // 止めているときに、見ているステップに、まだ出ていない出来事があれば、いつまでを出しているかを書く
  out.state.textContent =
    shown === null ? "" : `${stateText(shown, T, clock)}${!player.playing && shown.items.some((it) => it.t > T) ? `  ·  paused at +${clock(T)}, later messages not shown yet` : ""}`;
  out.live.textContent = String(player.steps.filter((n) => n.mode === "run").length);
  out.cost.textContent = timeline.cost !== undefined && T >= timeline.total ? `$${timeline.cost.toFixed(2)}` : "—";
  s.thread.retime(T);
  drawFollow(s);
};
// 描く: 図、一覧、右の列の見出しと上の帯、Follow のボタン、下の時間の線。見せるステップが、会話の列に描いてあるステップと違えば、先に作り直す
const paint = (s: Screen) => {
  const { player, figure, clock } = s;
  if (player.shown !== null && player.shown !== s.drawn) show(s, player.shown);
  const { T } = player;
  for (const n of player.steps) {
    const sel = n === player.shown;
    const ready = arrived(n, T, player.byId);
    figure.paint(n.id, { mode: n.mode, sel, hot: n === player.hover, pill: pill(n, T, clock, ready), got: ready > 0 });
    s.rows.draw(n.id, { mode: n.mode, kind: n.kind, line: n.line, state: stateText(n, T, clock), sel, hov: n === player.hover });
  }
  figure.place();
  drawHeader(s);
  s.line.draw(T, player.V);
};
// 再生のボタンの字は、動かした後にも直す（終わりから戻したのに Restart のままだった）
const label = (s: Screen) => {
  const { player, buttons } = s;
  buttons.play.textContent = playLabel(player.playing, player.V, player.paced.VT);
  for (const b of buttons.speeds) b.classList.toggle("on", Number(b.dataset.sp) === player.speed);
  drawMoves(s);
};
// ‹ msg と msg › は、行く先が無ければ押せなくする
const drawMoves = ({ player, thread, buttons }: Screen) => {
  const { shown } = player;
  const fin = over(shown);
  for (const { dir, b, none, tip } of buttons.moves) {
    b.disabled = fin ? thread.neighbour(dir) === undefined : spokenAt(shown?.items ?? [], player.T, dir) === undefined;
    b.title = b.disabled ? `${none[fin ? 0 : 1]} ${shown?.id ?? "this step"}` : tip;
  }
};
// 時刻を動かして出た出来事を描く。back は、時刻を戻したか（図の札と会話の列を空にしてから、出た出来事を足し直す。会話の列は、次に描くときに作り直す）。
// 再生でなく飛んだとき（fresh でない）も、線を渡っている札を消す（飛んだ先では、渡っている途中の札は無い）
const moved = (s: Screen, { back, arrived: list }: ReturnType<Player["seek"]>, fresh: boolean) => {
  if (back || !fresh) s.figure.clear();
  if (back) {
    s.thread.clear();
    s.drawn = null;
  }
  for (const a of list) arrive(s, a, fresh && !back);
};
// 読み手がステップ n を選んだ後に描く。動いていないステップなら、ワークフローが使った答え（スクリプトなら出力）の頭に着く
const picked = (s: Screen, n: Played) => {
  const { thread } = s;
  show(s, n);
  paint(s);
  label(s);
  if (thread.answerAt !== undefined && n.mode !== "run") thread.land(thread.answerAt);
  thread.here();
};
// 着いた通 node の頭に合わせ、一瞬だけ光らせる（次か前の通へ飛んだとき）
const land = ({ thread }: Screen, node: Element | undefined) => {
  if (node === undefined) return;
  thread.land(node);
  thread.flash(node);
};
