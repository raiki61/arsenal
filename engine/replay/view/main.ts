// 実行の再生のページの、ページの中のスクリプトの入口。ブラウザの中で動く。ここから読む物は、1 本にまとめて、HTML の script に入る（HTML は 1 枚で完結させる）。
// ページに埋めたデータ（state.ts の Data）を読み、部品（図は map.ts、会話の列は thread.ts）を置き、操作をつなぐ。見た目と動きは、オーナーが選んだデザイナーの試作のまま。
// 作り: 画面の状態（いまの時刻、再生中か、見せているステップ、追従しているか）を、ここに 1 か所で持ち、paint が、状態からステップごとの状態を決めてから、部品ごとに描く（図、一覧、上の帯、下の時間の線）。
// 図の欄の見え方（倍率と位置）は、図の部品が持つ。ここは、図の欄に使える大きさ（左の欄から、一覧の高さを引いた物）を渡す。
// 会話の列は、見せているステップを替えたときに作り直し、時刻が進んだときは、出た出来事を足す。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import type { Item } from "../timeline";
import { map } from "./map";
import { make } from "./message";
import { arrived, clockOf, type Data, delivers, followed, modeOf, PLAY, pace, pill, type Run, spokenAt, stateText, toRun } from "./state";
import { Thread } from "./thread";
import { span, summary } from "./words";

const need = <T extends Element>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (found === null) throw new Error(`replay: ${selector} is missing`);
  return found;
};
const DATA = JSON.parse(need("#data").textContent ?? "") as Data;
const TL = DATA.timeline;
const clock = clockOf(TL.total);
const thread = new Thread(need<HTMLElement>("#thread"), need<HTMLElement>("#jump"), clock);
const newer = need<HTMLElement>("#newer");
const lanes = need<HTMLElement>("#lanes");
const left = need<HTMLElement>("#left");
const roster = need<HTMLElement>("#roster");

// ---- 図 ----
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
// 図の欄に使える大きさ: 左の欄の幅と、左の欄の高さから一覧の行の高さ（と余白）を引いた物
const room = () => ({ w: left.clientWidth, h: left.clientHeight - [...roster.children].reduce((h, e) => h + (e as HTMLElement).offsetHeight, 14) });

// ---- ステップ: 記録に、時刻から決まる状態と、一覧の行と、下の時間の線の棒を足した物 ----
type View = Run & {
  row: HTMLElement; // 一覧の行と、その最後の出来事と状態の字
  last: HTMLElement;
  st: HTMLElement;
  bar?: HTMLElement; // 下の時間の線の棒
};
const steps: View[] = TL.steps.map((s) => {
  const row = make("div", "row wait");
  // 一覧の行は、キーボードでも選べる（Tab で移り、Enter か Space で選ぶ）
  row.tabIndex = 0;
  row.setAttribute("role", "button");
  row.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      row.click();
    }
  });
  // 名前は切らずに折り返す。全部の名前は、説明（title）にも置く
  const name = make("span", "nm", s.id);
  name.title = s.id;
  const [last, st] = [make("span", "last"), make("span", "st")];
  row.append(make("span", "dot"), name, last, st);
  roster.append(row);
  const n: View = { ...toRun(s), row, last, st };
  // マウスで選んだら、キーの入力（Space、矢印）を会話の列へ移す。キーボードで選んだとき（Enter、Space）は、行に残す
  row.onclick = (e) => {
    pick(n);
    if (e.detail > 0) thread.column.focus({ preventScroll: true });
  };
  row.onmouseenter = () => hovering(n);
  row.onmouseleave = () => hovering(null);
  return n;
});
const byId = new Map(steps.map((s) => [s.id, s]));
const receivers = (n: View) => steps.filter((x) => x.deps.includes(n.id));

// ---- 時刻 ----
const queue = steps.flatMap((n) => n.items.map((it) => ({ n, it }))).sort((a, b) => a.it.t - b.it.t);
const { VT, toV, toT, squeezed } = pace(TL.steps, TL.total);

// ---- 画面の状態 ----
let T = 0;
let V = 0;
let applied = 0; // queue のうち、出した出来事の数
let playing = false;
let speed = 2;
let shown: View | null = null; // 会話の列に見せているステップ
let hover: View | null = null; // 一覧の行か図の名前の札の上にマウスがあるステップ。行と図の箱の両方を光らせる
let follow = true;
let paused = false; // Follow のまま、読み手が上へ戻して読んでいる間。ステップを移らない
let holdUntil = 0; // 追っているステップが済んだ後、答えを見せている間の終わり（実時間）

// n の i 番目に出た出来事を、会話の列に足す
const put = (n: View, i: number, fresh: boolean) => thread.put(n, i, fresh, delivers(n) ? receivers(n).map((x) => x.id) : [], delivers(n));
// 見せるステップを替え、会話の列を作り直す。まだ何も出ていなければ、いつ始まるかと、入力がいくつ届いたかを、列の真ん中に出す
const show = (n: View) => {
  shown = n;
  thread.clear();
  need("#tName").textContent = n.id;
  for (let i = 0; i < n.seen.length; i++) put(n, i, false);
  if (n.seen.length === 0) {
    const h = make("div", "hint");
    h.append(n.from !== undefined ? `${n.id} starts at +${clock(n.from)}${n.deps.length > 0 ? ` · ${arrived(n, T, byId)} of ${n.deps.length} inputs ready` : ""}. ` : "Nothing from this step yet. ");
    if (!follow) {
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
  for (const x of steps) x.bar?.classList.toggle("sel", x === n);
};

// ---- 図と一覧 ----
const drawFigure = () => {
  for (const n of steps) figure.paint(n.id, { mode: n.mode, sel: n === shown, hot: n === hover, pill: pill(n, T, clock, byId), got: arrived(n, T, byId) > 0 });
  figure.place();
};
const drawRoster = () => {
  for (const n of steps) {
    n.row.className = `row ${n.mode} ${n.kind}${n === shown ? " sel" : ""}${n === hover ? " hov" : ""}`;
    // 一覧の行の、最後の出来事。「名前 数」の組の中では折り返さず、「 · 」でだけ折り返す
    n.last.textContent =
      n.mode === "wait"
        ? ""
        : n.line
            .split(" · ")
            .map((x) => x.replace(/ /g, " "))
            .join(" · ");
    n.st.textContent = n.mode === "wait" ? "" : stateText(n, T, clock);
  }
};

// ---- 上の帯と、右の列の見出しと、Follow のボタン ----
const out = { state: need("#tState"), live: need("#live"), cost: need("#cost") };
const followButton = need<HTMLButtonElement>("#follow");
// Follow のボタン: 追っている（on）、読み手が上へ戻して止めている（paused、琥珀の点）、追っていない（off）、実行が済んだ（押せない）
const FOLLOW = {
  on: ["Following the run", "On: shows the running step and keeps its newest message in view. Click to stop; picking a step also stops it."],
  paused: ["Resume following", "Paused because you scrolled up. Click to go back to the running step and its newest message."],
  off: ["Follow the run", "Off. Click to show the running step and keep its newest message in view."],
  over: ["Run finished", "The run has finished. Use Restart or the timeline to watch it again."],
} as const;
const drawFollow = () => {
  const st = T >= TL.total ? "over" : !follow ? "off" : paused ? "paused" : "on";
  followButton.disabled = st === "over";
  followButton.className = `b${st === "on" || st === "paused" ? ` ${st}` : ""}`;
  [followButton.textContent, followButton.title] = FOLLOW[st];
};
const drawHeader = () => {
  // 止めているときに、見ているステップに、まだ出ていない出来事があれば、いつまでを出しているかを書く
  out.state.textContent = shown === null ? "" : `${stateText(shown, T, clock)}${!playing && shown.items.some((it) => it.t > T) ? `  ·  paused at +${clock(T)}, later messages not shown yet` : ""}`;
  out.live.textContent = String(steps.filter((n) => n.mode === "run").length);
  out.cost.textContent = TL.cost !== undefined && T >= TL.total ? `$${TL.cost.toFixed(2)}` : "—";
  thread.retime(T);
  drawFollow();
};

// ---- 下の時間の線: ステップごとの棒、縮めた間の札、いまの時刻 ----
steps.forEach((n, i) => {
  if (n.from === undefined) return;
  const [a, b] = [toV(n.from), toV(n.to ?? TL.total)];
  n.bar = make("div", "bar");
  n.bar.title = n.id;
  n.bar.style.cssText = `left:${(a / VT) * 100}%;width:max(3px,${((b - a) / VT) * 100}%);top:${5 + i * (38 / steps.length)}px`;
  lanes.append(n.bar);
});
// 縮めた間の札。帯の右の 3 割にある札は、点線の左へ字を出す。字が帯からはみ出るなら、短い字にする（gapFit）
const gaps = squeezed.map(({ at, ms }) => {
  const full = `${span(ms)} of silence squeezed`;
  const g = make("div", "gap", full);
  if (at > 70) {
    g.style.right = `${100 - at}%`;
    g.style.borderLeft = "0";
    g.style.borderRight = "1px dashed #cbd5e1";
    g.style.padding = "1px 3px 0 0";
  } else g.style.left = `${at}%`;
  g.title = `${span(ms)} with no log entries, shortened on the timeline`;
  lanes.append(g);
  return { g, full, short: `${span(ms)} squeezed` };
});
const gapFit = () => {
  const L = lanes.getBoundingClientRect();
  for (const { g, full, short } of gaps) {
    g.textContent = full;
    const r = g.getBoundingClientRect();
    if (r.left < L.left || r.right > L.right) g.textContent = short;
  }
};
const now = { clock: need("#clock"), headline: need<HTMLElement>("#headline"), past: need<HTMLElement>("#past") };
const drawTimeline = () => {
  now.clock.textContent = `${clock(T)} / ${clock(TL.total)}`;
  const p = `${(V / VT) * 100}%`;
  now.headline.style.left = p;
  now.past.style.width = p;
};

// ---- 状態を決めてから、部品ごとに描く ----
const paint = () => {
  for (const n of steps) n.mode = modeOf(n, T);
  // Follow で見ているステップが再生の中で済んだら、答えを PLAY.holdMs だけ見せてから移る
  if (follow && shown !== null && shown.mode !== "run" && shown.mode !== "wait" && !shown.settled) {
    shown.settled = true;
    holdUntil = playing ? performance.now() + PLAY.holdMs : 0;
  }
  if (follow && !paused && performance.now() >= holdUntil) {
    const want = followed(steps, shown);
    if (want !== undefined && want !== shown) show(want);
  }
  drawFigure();
  drawRoster();
  drawHeader();
  drawTimeline();
};
const hovering = (n: View | null) => {
  hover = n;
  paint();
};
// 時刻 T までに出た出来事を 1 つ足す
const apply = ({ n, it }: { n: View; it: Item }, fresh: boolean) => {
  n.seen.push(it);
  n.line = summary(n, it) ?? n.line;
  if ((it.k === "answer" || it.k === "out") && delivers(n) && fresh && playing) for (const to of receivers(n)) figure.fly(n.id, to.id);
  if (shown !== n) return;
  // 一番下に居る読み手だけを、新しい通へ送る。上へ戻して読んでいる人は動かさず、「↓ Newest」を出す（読んでいる所から引きはがすと、読めなかった）
  // Follow で見ている AI が答えたら、答えの頭に合わせる（済んだ後、答えを PLAY.holdMs だけ見せる）
  const was = thread.pinned;
  const node = put(n, n.seen.length - 1, fresh);
  if (was && follow && fresh && it.k === "answer" && node !== undefined) {
    thread.reveal(node);
    thread.scrollTo(thread.column.scrollTop);
    thread.flash(node);
  } else if (was) thread.toBottom();
  else if (fresh) newer.hidden = false;
};
// 時刻を動かす。fresh は、再生と ‹ msg・msg › で進めたか（出た出来事に、出てくる動きを付ける）。
// ほか（開いたとき、読み手が帯で飛んだとき）は、飛んだ先の時刻で済んでいるステップの、答えを見せて止まるのを省く
const seek = (to: number, fresh: boolean) => {
  const v = Math.max(0, Math.min(VT, to));
  const t = toT(v);
  const back = t < T;
  const keep = shown;
  if (back) {
    applied = 0;
    for (const n of steps) {
      n.seen = [];
      n.line = "";
      n.settled = false;
    }
    figure.clear();
    holdUntil = 0;
    shown = null;
    thread.clear();
  }
  if (!fresh) {
    for (const n of steps) n.settled = n.to !== undefined && n.to <= t;
    holdUntil = 0;
  }
  V = v;
  T = t;
  while (applied < queue.length && (queue[applied]?.it.t ?? Number.POSITIVE_INFINITY) <= T) {
    const q = queue[applied++];
    if (q !== undefined) apply(q, fresh && !back);
  }
  if (back && keep !== null) show(keep);
  paint();
  label();
};

// ---- 操作 ----
// 読み手が Follow を入れたときは、見ているステップが済んでいても、答えを見せて止まらずに移る
const setFollow = (on: boolean) => {
  follow = on;
  paused = false;
  if (on && shown !== null && shown.mode !== "run" && shown.mode !== "wait") {
    shown.settled = true;
    holdUntil = 0;
  }
  drawFollow();
};
// 済んだ（か失敗した）ステップ。会話の中の位置で、次と前の通を探す
const over = (n: View | null) => n !== null && (n.mode === "done" || n.mode === "fail");
// ステップを選ぶ。動いていないステップなら、ワークフローが使った答え（スクリプトなら出力）の頭に着く
function pick(n: View) {
  setFollow(false);
  show(n);
  paint();
  label();
  if (thread.answerAt !== undefined && n.mode !== "run") thread.land(thread.answerAt);
  thread.here();
}
newer.onclick = () => {
  thread.toBottom();
  paused = false;
  newer.hidden = true;
  drawFollow();
  paint();
};
// 読み手が上へ戻したら、Follow を止め（paused）、一番下まで戻したら続ける。スクリプトが動かした分（mine）では止めない
const column = thread.column;
column.addEventListener("scroll", () => {
  thread.pinned = column.scrollHeight - column.scrollTop - column.clientHeight < 48;
  if (Math.abs(column.scrollTop - thread.mine) >= 2) paused = follow && !thread.pinned;
  if (!playing) label();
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
  { dir: 1, b: need<HTMLButtonElement>("#next"), none: ["No later message in", "This is the last message of"] },
  { dir: -1, b: need<HTMLButtonElement>("#prev"), none: ["No earlier message in", "This is the first message of"] },
].map((x) => ({ ...x, tip: x.b.title }));
// 再生のボタンの字は、動かした後にも直す（終わりから戻したのに Restart のままだった）。‹ msg と msg › は、行く先が無ければ押せなくする
function label() {
  playButton.textContent = playing ? "❚❚ Pause" : V >= VT ? "↺ Restart" : "▶ Play";
  const fin = over(shown);
  for (const { dir, b, none, tip } of moves) {
    b.disabled = fin ? thread.neighbour(dir) === undefined : spokenAt(shown?.items ?? [], T, dir) === undefined;
    b.title = b.disabled ? `${none[fin ? 0 : 1]} ${shown?.id ?? "this step"}` : tip;
  }
}
const setPlaying = (on: boolean) => {
  playing = on;
  label();
};
let last = 0;
const tick = (at: number) => {
  const dt = Math.min(100, at - last);
  if (playing) {
    seek(V + dt * speed, true);
    figure.flight(dt, speed, PLAY.flightMs);
    if (V >= VT) setPlaying(false);
  }
  last = at;
  requestAnimationFrame(tick);
};
playButton.onclick = () => {
  if (V >= VT) {
    seek(0, false);
    setFollow(true);
    paint();
  }
  setPlaying(!playing);
};
// 見ているステップの、次か前の通へ飛ぶ。着いた通の頭に合わせ、一瞬だけ光らせる
const step = (dir: number) => {
  if (over(shown)) {
    const to = thread.neighbour(dir);
    if (to !== undefined) {
      thread.land(to);
      thread.flash(to);
    }
    label();
    return;
  }
  const t = spokenAt(shown?.items ?? [], T, dir);
  if (t === undefined) return;
  setPlaying(false);
  seek(toV(t) + 0.001, true);
  if (thread.lastMsg === undefined) return;
  thread.land(thread.lastMsg);
  thread.flash(thread.lastMsg);
};
for (const { dir, b } of moves) b.onclick = () => step(dir);
followButton.onclick = () => {
  if (follow && !paused) setFollow(false);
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
    speed = Number(b.dataset.sp);
    for (const x of speeds) x.classList.toggle("on", x === b);
  };
// 下の時間の線を押すか引くと、その時刻へ動く
let scrub = false;
const scrubTo = (e: PointerEvent) => {
  const r = lanes.getBoundingClientRect();
  seek(((e.clientX - r.left) / r.width) * VT, false);
};
lanes.addEventListener("pointerdown", (e) => {
  scrub = true;
  lanes.setPointerCapture(e.pointerId);
  scrubTo(e);
});
lanes.addEventListener("pointermove", (e) => {
  if (scrub) scrubTo(e);
});
lanes.addEventListener("pointerup", () => {
  scrub = false;
});
// キー: Space で再生と止める、矢印で次と前の通。ページか会話の列がキーを受けているときだけ（ボタンや一覧の行がキーを受けているときは、取らない）。
// 再生が終わった後の Space は、会話の列のスクロールに任せる
document.addEventListener("keydown", (e) => {
  const free = e.target === document.body || e.target === column || e.target === document.documentElement;
  if (!free) return;
  if (e.code === "Space" && V < VT && !e.shiftKey) {
    e.preventDefault();
    playButton.click();
  }
  if (e.code === "ArrowRight") step(1);
  if (e.code === "ArrowLeft") step(-1);
});
// Fit map で、図を全体が入る値に戻す。欄の大きさが変わったら、読み手が図を動かしていなければ、合わせ直す（ページを開いたときは、ビューアがまだ大きさを持たないことがある）
need<HTMLElement>("#fit").onclick = () => figure.fit(room());
new ResizeObserver(() => {
  figure.refit(room());
  gapFit();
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
