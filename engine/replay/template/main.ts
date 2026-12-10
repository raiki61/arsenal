// 実行の再生のページの、ページの中のスクリプトの入口。ブラウザの中で動く。殻（index.html）が読み、まとめて 1 枚に入る。
// ページに埋めたデータ（state.ts の Data）を読み、部品（図は map.ts、一覧は roster.ts、会話の列は thread.ts、下の時間の線は lanes.ts）を置き、操作をつなぐ。見た目と動きは、オーナーが選んだデザイナーの試作のまま。
// 作り: 画面の状態（ui。いまの時刻、再生中か、見せているステップ、追従しているか）を、ここに 1 か所で持ち、paint が、状態からステップごとの状態を決めてから、部品ごとに描く。
// 会話の列は、見せているステップを替えたときに作り直し、時刻が進んだときは、出た出来事を足す。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import type { Item } from "../timeline";
import { lanes } from "./lanes";
import { map } from "./map";
import { make } from "./message";
import { roster } from "./roster";
import { arrived, clockOf, type Data, type Dir, delivers, followed, followState, modeOf, PLAY, type Played, pace, pill, playLabel, spokenAt, stateText, toPlayed } from "./state";
import { Thread } from "./thread";
import { notYet, summary } from "./words";

const need = <T extends Element>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (found === null) throw new Error(`replay: ${selector} is missing`);
  return found;
};
const DATA = JSON.parse(need("#data").textContent ?? "") as Data;
const TL = DATA.timeline;
const clock = clockOf(TL.total);
const steps: Played[] = TL.steps.map(toPlayed);
const byId = new Map(steps.map((s) => [s.id, s]));
const receivers = (n: Played) => steps.filter((x) => x.deps.includes(n.id));
const queue = steps.flatMap((n) => n.items.map((it) => ({ n, it }))).sort((a, b) => a.it.t - b.it.t);
const paced = pace(TL.steps, TL.total);
const { VT, toV, toT } = paced;

// ---- 画面の状態 ----
const ui = {
  T: 0, // 実行の時刻
  V: 0, // 縮めた時刻
  applied: 0, // queue のうち、出した出来事の数
  playing: false,
  speed: 2,
  shown: null as Played | null, // 会話の列に見せているステップ
  hover: null as Played | null, // 一覧の行か図の名前の札の上にマウスがあるステップ。行と図の箱の両方を光らせる
  follow: true,
  paused: false, // Follow のまま、読み手が上へ戻して読んでいる間。ステップを移らない
  holdUntil: 0, // 追っているステップが済んだ後、答えを見せている間の終わり（実時間）
};

// ---- 部品 ----
const thread = new Thread(need<HTMLElement>("#thread"), need<HTMLElement>("#jump"), clock);
const column = thread.column;
const newer = need<HTMLElement>("#newer");
const left = need<HTMLElement>("#left");
const figure = map(
  need<HTMLElement>("#stage"),
  DATA.figure,
  TL.steps.map((s) => s.id),
  {
    pick: (id) => {
      const n = byId.get(id);
      if (n !== undefined) pick(n);
    },
    hover: (id) => hovering(byId.get(id ?? "") ?? null),
  },
);
// マウスで選んだら、キーの入力（Space、矢印）を会話の列へ移す。キーボードで選んだとき（Enter、Space）は、行に残す
const rows = roster(
  need<HTMLElement>("#roster"),
  TL.steps.map((s) => s.id),
  {
    pick: (id, byMouse) => {
      const n = byId.get(id);
      if (n === undefined) return;
      pick(n);
      if (byMouse) column.focus({ preventScroll: true });
    },
    hover: (id) => hovering(id === null ? null : (byId.get(id) ?? null)),
  },
);
const line = lanes({ lanes: need("#lanes"), past: need("#past"), headline: need("#headline"), clock: need("#clock") }, TL.steps, paced, TL.total, clock, (v) => seek(v, false));
// 図の欄に使える大きさ: 左の欄の幅と、左の欄の高さから一覧の行の高さと、一覧の上下の余白と線の分（試作の値）を引いた物
const room = () => ({ w: left.clientWidth, h: left.clientHeight - rows.height() - 14 });

// n の i 番目に出た出来事を、会話の列に足す
const put = (n: Played, i: number, fresh: boolean) => thread.put(n, i, fresh, delivers(n) ? receivers(n).map((x) => x.id) : [], delivers(n));
// 見せるステップを替え、会話の列を作り直す。まだ何も出ていなければ、いつ始まるかと、入力がいくつ届いたかを、列の真ん中に出す
const show = (n: Played) => {
  ui.shown = n;
  thread.clear();
  need("#tName").textContent = n.id;
  for (let i = 0; i < n.seen.length; i++) put(n, i, false);
  if (n.seen.length === 0) {
    const h = make("div", "hint");
    h.append(notYet(n.id, n.from, arrived(n, ui.T, byId), n.deps.length, clock));
    if (!ui.follow) {
      const a = make("button", "linkish", "Follow the run");
      a.onclick = () => {
        setFollow(true);
        paint();
      };
      h.append(a);
    }
    thread.hint(h);
  }
  thread.toBottom();
  newer.hidden = true;
  line.select(n.id);
};

// ---- 描く: 図、一覧、右の列の見出しと上の帯、Follow のボタン、下の時間の線 ----
const out = { state: need("#tState"), live: need("#live"), cost: need("#cost") };
const followButton = need<HTMLButtonElement>("#follow");
const FOLLOW = {
  on: ["Following the run", "On: shows the running step and keeps its newest message in view. Click to stop; picking a step also stops it."],
  paused: ["Resume following", "Paused because you scrolled up. Click to go back to the running step and its newest message."],
  off: ["Follow the run", "Off. Click to show the running step and keep its newest message in view."],
  over: ["Run finished", "The run has finished. Use Restart or the timeline to watch it again."],
} as const;
const drawFollow = () => {
  const st = followState(ui.T, TL.total, ui.follow, ui.paused);
  followButton.disabled = st === "over";
  followButton.className = `b${st === "on" || st === "paused" ? ` ${st}` : ""}`;
  [followButton.textContent, followButton.title] = FOLLOW[st];
};
const drawHeader = () => {
  const { shown, T } = ui;
  // 止めているときに、見ているステップに、まだ出ていない出来事があれば、いつまでを出しているかを書く
  out.state.textContent = shown === null ? "" : `${stateText(shown, T, clock)}${!ui.playing && shown.items.some((it) => it.t > T) ? `  ·  paused at +${clock(T)}, later messages not shown yet` : ""}`;
  out.live.textContent = String(steps.filter((n) => n.mode === "run").length);
  out.cost.textContent = TL.cost !== undefined && T >= TL.total ? `$${TL.cost.toFixed(2)}` : "—";
  thread.retime(T);
  drawFollow();
};
const paint = () => {
  const { T } = ui;
  for (const n of steps) n.mode = modeOf(n, T);
  // Follow で見ているステップが再生の中で済んだら、答えを PLAY.holdMs だけ見せてから移る
  const { shown } = ui;
  if (ui.follow && shown !== null && shown.mode !== "run" && shown.mode !== "wait" && !shown.settled) {
    shown.settled = true;
    ui.holdUntil = ui.playing ? performance.now() + PLAY.holdMs : 0;
  }
  if (ui.follow && !ui.paused && performance.now() >= ui.holdUntil) {
    const want = followed(steps, ui.shown);
    if (want !== undefined && want !== ui.shown) show(want);
  }
  for (const n of steps) {
    const sel = n === ui.shown;
    const hov = n === ui.hover;
    figure.paint(n.id, { mode: n.mode, sel, hot: hov, pill: pill(n, T, clock, byId), got: arrived(n, T, byId) > 0 });
    rows.draw(n.id, { mode: n.mode, kind: n.kind, line: n.line, state: stateText(n, T, clock), sel, hov });
  }
  figure.place();
  drawHeader();
  line.draw(T, ui.V);
};
const hovering = (n: Played | null) => {
  ui.hover = n;
  paint();
};

// ---- 時刻 ----
// 時刻 T までに出た出来事を 1 つ足す
const apply = ({ n, it }: { n: Played; it: Item }, fresh: boolean) => {
  n.seen.push(it);
  n.line = summary(n, it) ?? n.line;
  if ((it.k === "answer" || it.k === "out") && delivers(n) && fresh && ui.playing) for (const to of receivers(n)) figure.fly(n.id, to.id);
  if (ui.shown !== n) return;
  // 一番下に居る読み手だけを、新しい通へ送る。上へ戻して読んでいる人は動かさず、「↓ Newest」を出す（読んでいる所から引きはがすと、読めなかった）
  // Follow で見ている AI が答えたら、答えの頭に合わせる（済んだ後、答えを PLAY.holdMs だけ見せる）
  const was = thread.pinned;
  const node = put(n, n.seen.length - 1, fresh);
  if (was && ui.follow && fresh && it.k === "answer" && node !== undefined) {
    thread.reveal(node);
    thread.scrollTo(column.scrollTop);
    thread.flash(node);
  } else if (was) thread.toBottom();
  else if (fresh) newer.hidden = false;
};
// 時刻を動かす。fresh は、再生と ‹ msg・msg › で進めたか（出た出来事に、出てくる動きを付ける）。
// ほか（開いたとき、読み手が帯で飛んだとき）は、飛んだ先の時刻で済んでいるステップの、答えを見せて止まるのを省く
const seek = (to: number, fresh: boolean) => {
  const v = Math.max(0, Math.min(VT, to));
  const t = toT(v);
  const back = t < ui.T;
  const keep = ui.shown;
  if (back) {
    ui.applied = 0;
    for (const n of steps) {
      n.seen = [];
      n.line = "";
      n.settled = false;
    }
    figure.clear();
    ui.holdUntil = 0;
    ui.shown = null;
    thread.clear();
  }
  if (!fresh) {
    for (const n of steps) n.settled = n.to !== undefined && n.to <= t;
    ui.holdUntil = 0;
  }
  ui.V = v;
  ui.T = t;
  while (ui.applied < queue.length && (queue[ui.applied]?.it.t ?? Number.POSITIVE_INFINITY) <= t) {
    const q = queue[ui.applied++];
    if (q !== undefined) apply(q, fresh && !back);
  }
  if (back && keep !== null) show(keep);
  paint();
  label();
};

// ---- 操作 ----
// 読み手が Follow を入れたときは、見ているステップが済んでいても、答えを見せて止まらずに移る
const setFollow = (on: boolean) => {
  ui.follow = on;
  ui.paused = false;
  const { shown } = ui;
  if (on && shown !== null && shown.mode !== "run" && shown.mode !== "wait") {
    shown.settled = true;
    ui.holdUntil = 0;
  }
  drawFollow();
};
// 済んだ（か失敗した）ステップ。会話の中の位置で、次と前の通を探す
const over = (n: Played | null) => n !== null && (n.mode === "done" || n.mode === "fail");
// ステップを選ぶ。動いていないステップなら、ワークフローが使った答え（スクリプトなら出力）の頭に着く
function pick(n: Played) {
  setFollow(false);
  show(n);
  paint();
  label();
  if (thread.answerAt !== undefined && n.mode !== "run") thread.land(thread.answerAt);
  thread.here();
}
newer.onclick = () => {
  thread.toBottom();
  ui.paused = false;
  newer.hidden = true;
  drawFollow();
  paint();
};
// 読み手が上へ戻したら、Follow を止め（paused）、一番下まで戻したら続ける。スクリプトが動かした分（mine）では止めない
column.addEventListener("scroll", () => {
  thread.pinned = column.scrollHeight - column.scrollTop - column.clientHeight < 48;
  if (Math.abs(column.scrollTop - thread.mine) >= 2) ui.paused = ui.follow && !thread.pinned;
  if (!ui.playing) label();
  if (thread.pinned) newer.hidden = true;
  thread.here();
  drawFollow();
});
// 会話の列は、押すとキーの入力を受ける（Space と矢印を、ほかの所に取られない）
column.tabIndex = -1;
column.addEventListener("mousedown", () => column.focus({ preventScroll: true }));
// 押したボタンからフォーカスを外す（Space が、押したボタンをもう 1 度押さない）
document.addEventListener("click", (e) => {
  if (e.target instanceof Element) e.target.closest("button")?.blur();
});
const playButton = need<HTMLElement>("#play");
// 見ているステップの、次か前の通。済んだステップでは、時刻を変えず、会話の中の位置で探す。動いているステップでは、次か前の発言の時刻
const moves = [
  { dir: 1 as const, b: need<HTMLButtonElement>("#next"), none: ["No later message in", "This is the last message of"] },
  { dir: -1 as const, b: need<HTMLButtonElement>("#prev"), none: ["No earlier message in", "This is the first message of"] },
].map((x) => ({ ...x, tip: x.b.title }));
// 再生のボタンの字は、動かした後にも直す（終わりから戻したのに Restart のままだった）。‹ msg と msg › は、行く先が無ければ押せなくする
function label() {
  playButton.textContent = playLabel(ui.playing, ui.V, VT);
  const { shown } = ui;
  const fin = over(shown);
  for (const { dir, b, none, tip } of moves) {
    b.disabled = fin ? thread.neighbour(dir) === undefined : spokenAt(shown?.items ?? [], ui.T, dir) === undefined;
    b.title = b.disabled ? `${none[fin ? 0 : 1]} ${shown?.id ?? "this step"}` : tip;
  }
}
const setPlaying = (on: boolean) => {
  ui.playing = on;
  label();
};
const togglePlay = () => {
  if (ui.V >= VT) {
    seek(0, false);
    setFollow(true);
    paint();
  }
  setPlaying(!ui.playing);
};
playButton.onclick = togglePlay;
let last = 0;
const tick = (at: number) => {
  const dt = Math.min(100, at - last);
  if (ui.playing) {
    seek(ui.V + dt * ui.speed, true);
    figure.flight(dt, ui.speed, PLAY.flightMs);
    if (ui.V >= VT) setPlaying(false);
  }
  last = at;
  requestAnimationFrame(tick);
};
// 見ているステップの、次か前の通へ飛ぶ。着いた通の頭に合わせ、一瞬だけ光らせる
const step = (dir: Dir) => {
  if (over(ui.shown)) {
    const to = thread.neighbour(dir);
    if (to !== undefined) {
      thread.land(to);
      thread.flash(to);
    }
    label();
    return;
  }
  const t = spokenAt(ui.shown?.items ?? [], ui.T, dir);
  if (t === undefined) return;
  setPlaying(false);
  seek(toV(t) + 0.001, true);
  if (thread.lastMsg === undefined) return;
  thread.land(thread.lastMsg);
  thread.flash(thread.lastMsg);
};
for (const { dir, b } of moves) b.onclick = () => step(dir);
followButton.onclick = () => {
  if (ui.follow && !ui.paused) setFollow(false);
  else {
    setFollow(true);
    paint();
    thread.toBottom();
    newer.hidden = true;
  }
  paint();
};
const speeds = [...document.querySelectorAll<HTMLElement>("[data-sp]")];
for (const b of speeds)
  b.onclick = () => {
    ui.speed = Number(b.dataset.sp);
    for (const x of speeds) x.classList.toggle("on", x === b);
  };
// キー: Space で再生と止める、矢印で次と前の通。ページか会話の列がキーを受けているときだけ（ボタンや一覧の行がキーを受けているときは、取らない）。
// 再生が終わった後の Space は、会話の列のスクロールに任せる
document.addEventListener("keydown", (e) => {
  const free = e.target === document.body || e.target === column || e.target === document.documentElement;
  if (!free) return;
  if (e.code === "Space" && ui.V < VT && !e.shiftKey) {
    e.preventDefault();
    togglePlay();
  }
  if (e.code === "ArrowRight") step(1);
  if (e.code === "ArrowLeft") step(-1);
});
// Fit map で、図を全体が入る値に戻す。欄の大きさが変わったら、読み手が図を動かしていなければ、合わせ直す（ページを開いたときは、ビューアがまだ大きさを持たないことがある）
need<HTMLElement>("#fit").onclick = () => figure.fit(room());
new ResizeObserver(() => {
  figure.refit(room());
  line.fit();
}).observe(left);

// ---- 始め ----
need("#title").textContent = TL.workflow;
need("#status").textContent = TL.status;
need("#status").classList.toggle("bad", TL.status !== "completed");
need("#failure").textContent = TL.failure ?? "";
need("#when").textContent = `started ${TL.started.replace("T", " ").replace(/\.\d+Z$/, " UTC")}`;
figure.fit(room());
seek(0, false);
setPlaying(true);
// リンクで、時刻とステップを指して開ける: #t=<秒>&node=<id>
const hash = new URLSearchParams(location.hash.slice(1));
if (hash.has("t") || hash.has("node")) {
  setPlaying(false);
  seek(toV(Number(hash.get("t") ?? 0) * 1000), false);
  const n = byId.get(hash.get("node") ?? "");
  if (n !== undefined) pick(n);
}
requestAnimationFrame((at) => {
  last = at;
  requestAnimationFrame(tick);
});
