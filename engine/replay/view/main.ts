// 実行の再生のページの、ページの中のスクリプトの入口。ブラウザの中で動く。ここから読む物は、1 本にまとめて、HTML の script に入る（HTML は 1 枚で完結させる）。
// ページに埋めたデータ（state.ts の Data）を読み、部品（図は map.ts、会話の列は thread.ts）を置き、操作をつなぐ。
// 作り: 画面の状態（いまの時刻、再生中か、見せているステップ、追従しているか）を、ここに 1 か所で持ち、paint が、状態からステップごとの状態を決めてから、部品ごとに描く（図、一覧、上の帯、下の時間の線）。
// 会話の列は、見せているステップを替えたときに作り直し、時刻が進んだときは、出た出来事を足す。
// 置き場: 図はページの上の帯に、縮めずに横の真ん中に置き、帯より広い分は帯の中を送る。どの幅でも同じ並び（オーナーの決め）。拡大縮小は、帯の中で、Ctrl（Mac は ⌘）を押しながらのホイールとピンチ、帯のボタンで、1〜3 倍。図の置き場と倍率は、ここだけが知る。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import type { Item } from "../timeline";
import { map } from "./map";
import { make } from "./message";
import { badge, clockOf, type Data, delivers, finished, followed, modeOf, note, PLAY, pace, type Run, spokenAt, stateText, toRun } from "./state";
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

// ---- 図: ページの上の帯に置く ----
const figure = map(DATA.map, PLAY.flightMs);
const stage = need<HTMLElement>("#stage");
stage.append(figure.svg);

// ---- ステップ: 記録に、時刻から決まる状態と、一覧の行と、下の時間の線の棒を足した物 ----
type View = Run & {
  row: HTMLElement; // 一覧の行と、その最後の出来事と状態の字
  last: HTMLElement;
  st: HTMLElement;
  bar?: HTMLElement; // 下の時間の線の棒
};
const roster = need<HTMLElement>("#roster");
const steps: View[] = TL.steps.map((s) => {
  const box = figure.box(s.id);
  if (box === undefined) throw new Error(`replay: the box of ${s.id} is missing`);
  const row = make("div", "row wait");
  // 一覧の行は、キーボードでも選べる（Tab で移り、Enter で選ぶ）
  row.tabIndex = 0;
  row.setAttribute("role", "button");
  // 名前は切らずに折り返す。全部の名前は、説明（title）にも置く
  const name = make("span", "nm", s.id);
  name.title = s.id;
  const [last, st] = [make("span", "last"), make("span", "st")];
  row.append(make("span", "dot"), name, last, st);
  roster.append(row);
  const n: View = { ...toRun(s), row, last, st };
  box.addEventListener("click", () => pick(n));
  box.addEventListener("mouseenter", () => hovering(n));
  box.addEventListener("mouseleave", () => hovering(null));
  row.addEventListener("keydown", (e) => {
    if (e.key === "Enter") pick(n);
  });
  // マウスで選んだら、キーの入力（Space、矢印）を会話の列へ移す。キーボードで選んだとき（Enter）は、行に残す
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
let hover: View | null = null; // 一覧の行か図の箱の上にマウスがあるステップ。行と箱の両方を光らせる
let follow = true;
let paused = false; // Follow のまま、読み手が上へ戻して読んでいる間。ステップを移らない
let holdUntil = 0; // 追っているステップが済んだ後、答えを見せている間の終わり（実時間）
let zoom = 1; // 図の倍率

// 選んだ・マウスが乗ったステップの印の class。一覧の行で使う（図の箱は、図の部品が同じ印を付ける）
const lit = (n: View) => `${n === shown ? " sel" : ""}${n === hover ? " hot" : ""}`;
// n の i 番目に出た出来事を、会話の列に足す
const put = (n: View, i: number, fresh: boolean) => thread.put(n, i, fresh, delivers(n) ? receivers(n).map((x) => x.id) : [], delivers(n));
// 見せるステップを替え、会話の列を作り直す
const show = (n: View) => {
  shown = n;
  thread.clear();
  need("#tName").textContent = n.id;
  for (let i = 0; i < n.seen.length; i++) put(n, i, false);
  thread.toBottom();
  newer.hidden = true;
  for (const x of steps) x.bar?.classList.toggle("sel", x === n);
  figure.box(n.id)?.scrollIntoView({ block: "nearest", inline: "nearest" }); // 図が帯より広いか、拡大して帯に入らないときは、見せているステップの箱を帯の中へ送る
};

// ---- 図の倍率: 1〜3 倍。開いたときは 1 倍 ----
const ZOOM = { min: 1, max: 3, step: 0.5 };
const zooms = { out: need<HTMLButtonElement>("#zoomOut"), in: need<HTMLButtonElement>("#zoomIn"), reset: need<HTMLButtonElement>("#zoomReset") };
const drawZoom = () => {
  figure.zoom(zoom);
  // 帯の高さは、1 倍の図の高さと余白まで: 拡大した分を、帯の高さに数えず（下の余白を、その分だけ詰める）、帯の中を送って見る
  figure.svg.style.marginBottom = `${(1 - zoom) * figure.h}px`;
  zooms.out.disabled = zoom <= ZOOM.min;
  zooms.in.disabled = zoom >= ZOOM.max;
  zooms.reset.disabled = zoom === 1;
};
// 倍率を z にする。画面の at にある図の点を、同じ所に残す
const zoomTo = (z: number, at: { x: number; y: number }) => {
  const next = Math.min(ZOOM.max, Math.max(ZOOM.min, z));
  if (next === zoom) return;
  const was = figure.svg.getBoundingClientRect();
  const [fx, fy] = [(at.x - was.left) / zoom, (at.y - was.top) / zoom];
  zoom = next;
  drawZoom();
  const now = figure.svg.getBoundingClientRect();
  stage.scrollLeft += now.left + fx * zoom - at.x;
  stage.scrollTop += now.top + fy * zoom - at.y;
};
// ボタンでは、見せているステップの箱を中心に変え（見せているステップが無ければ、帯の真ん中）、箱が帯の端からはみ出たら、帯の中へ送る（帯の端の近くの箱は、図の端より先へは送れないので、拡大すると端からはみ出た）
const zoomBy = (z: number) => {
  const box = shown === null ? undefined : figure.box(shown.id);
  const r = (box ?? stage).getBoundingClientRect();
  zoomTo(z, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
  box?.scrollIntoView({ block: "nearest", inline: "nearest" });
};
zooms.in.onclick = () => zoomBy(zoom + ZOOM.step);
zooms.out.onclick = () => zoomBy(zoom - ZOOM.step);
zooms.reset.onclick = () => zoomBy(1);
// Ctrl（⌘）を押しながらのホイールと、ピンチ（ブラウザでは ctrlKey 付きの wheel で届く）。押していないホイールは、ふつうのスクロールのまま
stage.addEventListener(
  "wheel",
  (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    zoomTo(zoom * Math.exp(-e.deltaY / 400), { x: e.clientX, y: e.clientY });
  },
  { passive: false },
);
drawZoom();

// ---- 図と一覧 ----
const drawFigure = () => {
  for (const n of steps) figure.paint(n.id, { mode: n.mode, sel: n === shown, hot: n === hover, badge: badge(n, T, clock, byId), note: note(n, T, byId) });
};
const drawRoster = () => {
  for (const n of steps) {
    n.row.className = `row ${n.mode} ${n.kind}${lit(n)}`;
    // 一覧の行の、最後の出来事。「名前 数」の組の中では折り返さず、「 · 」でだけ折り返す
    n.last.textContent =
      n.mode === "wait"
        ? ""
        : n.line
            .split(" · ")
            .map((x) => x.replace(/ /g, "\u00a0"))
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
  over: ["Run finished", "The run has finished, so there is nothing to follow. Use Restart or the timeline to watch it again."],
} as const;
const drawFollow = () => {
  const st = T >= TL.total ? "over" : !follow ? "off" : paused ? "paused" : "on";
  followButton.disabled = st === "over";
  followButton.className = `b${st === "on" || st === "paused" ? ` ${st}` : ""}`;
  [followButton.textContent, followButton.title] = FOLLOW[st];
};
const drawHeader = () => {
  // 見ているステップに、まだ出ていない通があれば、いつまでを出しているかを書く
  out.state.textContent = shown === null ? "" : `${stateText(shown, T, clock)}${shown.seen.length < shown.items.length ? `  ·  showing up to +${clock(T)}` : ""}`;
  out.live.textContent = String(steps.filter((n) => n.mode === "run").length);
  out.cost.textContent = TL.cost !== undefined && T >= TL.total ? `$${TL.cost.toFixed(2)}` : "—";
  thread.retime(T);
  drawFollow();
};

// ---- 下の時間の線: ステップごとの棒、縮めた間の印、いまの時刻 ----
steps.forEach((n, i) => {
  if (n.from === undefined) return;
  const [a, b] = [toV(n.from), toV(n.to ?? TL.total)];
  n.bar = make("div", "bar");
  n.bar.title = n.id;
  n.bar.style.cssText = `left:${(a / VT) * 100}%;width:max(3px,${((b - a) / VT) * 100}%);top:${5 + i * (38 / steps.length)}px`;
  lanes.append(n.bar);
});
// 縮めた間は、点線だけを引き、長さは説明（title）に置く
for (const { at, ms } of squeezed) {
  const g = make("div", "gap");
  g.title = `${span(ms)} of silence squeezed`;
  g.style.left = `${at}%`;
  lanes.append(g);
}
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
  if (follow && shown !== null && finished(shown) && !shown.settled) {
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
// 時刻を動かす。how は、誰が動かしたか: 再生（play）、‹ msg と msg ›（step）、読み手が帯で飛んだ（jump）、ページを開いた（open）。
// 読み手が動かしたときは、飛んだ先の時刻で済んでいるステップだけ、答えを見せて止まるのを省く。ページを開いたときの分は、飛んだに数えない
const seek = (to: number, how: "play" | "step" | "jump" | "open") => {
  const v = Math.max(0, Math.min(VT, to));
  const t = toT(v);
  const back = t < T;
  const fresh = (how === "play" || how === "step") && !back;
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
  if (how === "step" || how === "jump") {
    for (const n of steps) n.settled = n.to !== undefined && n.to <= t;
    holdUntil = 0;
  }
  V = v;
  T = t;
  while (applied < queue.length && (queue[applied]?.it.t ?? Number.POSITIVE_INFINITY) <= T) {
    const q = queue[applied++];
    if (q !== undefined) apply(q, fresh);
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
  if (on && shown !== null && finished(shown)) {
    shown.settled = true;
    holdUntil = 0;
  }
  drawFollow();
};
// ステップを選ぶ。済んだステップなら、ワークフローが使った答え（スクリプトなら出力）の頭に着く
function pick(n: View) {
  setFollow(false);
  show(n);
  paint();
  if (thread.answerAt !== undefined && n.mode !== "run") thread.land(thread.answerAt);
  label();
}
newer.onclick = () => {
  thread.toBottom();
  paused = false;
  newer.hidden = true;
  paint();
};
// 読み手が上へ戻したら、Follow を止め（paused）、一番下まで戻したら続ける。スクリプトが動かした分（mine）では止めない
const column = thread.column;
column.addEventListener("scroll", () => {
  thread.pinned = column.scrollHeight - column.scrollTop - column.clientHeight < 48;
  if (Math.abs(column.scrollTop - thread.mine) >= 2) paused = follow && !thread.pinned;
  if (thread.pinned) newer.hidden = true;
  thread.here();
  label();
  drawFollow();
});
// 会話の列は、押すとキーの入力を受ける（Space と矢印を、ほかの所に取られない）
column.tabIndex = -1;
column.addEventListener("mousedown", () => column.focus({ preventScroll: true }));
const playButton = need<HTMLElement>("#play");
// 見ているステップの、次か前の通。済んだステップでは、時刻を変えず、会話の中の位置で探す。動いているステップでは、次か前の発言の時刻
const moves = [
  { dir: 1, b: need<HTMLButtonElement>("#next"), none: "No later message in" },
  { dir: -1, b: need<HTMLButtonElement>("#prev"), none: "No earlier message in" },
].map((x) => ({ ...x, tip: x.b.title }));
// 再生のボタンの字は、動かした後にも直す（終わりから戻したのに Restart のままだった）。‹ msg と msg › は、行く先が無ければ押せなくする
function label() {
  playButton.textContent = playing ? "❚❚ Pause" : V >= VT ? "↺ Restart" : "▶ Play";
  for (const { dir, b, none, tip } of moves) {
    b.disabled = shown === null || (finished(shown) ? thread.neighbour(dir) === undefined : spokenAt(shown.items, T, dir) === undefined);
    b.title = b.disabled ? `${none} ${shown?.id ?? "this step"}` : tip;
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
    seek(V + dt * speed, "play");
    figure.move(dt, speed);
    if (V >= VT) setPlaying(false);
  }
  last = at;
  requestAnimationFrame(tick);
};
playButton.onclick = () => {
  if (V >= VT) {
    seek(0, "jump");
    setFollow(true);
    paint();
  }
  setPlaying(!playing);
};
// 見ているステップの、次か前の通へ飛ぶ。着いた通の頭に合わせ、一瞬だけ光らせる
const step = (dir: number) => {
  if (finished(shown)) {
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
  seek(toV(t) + 0.001, "step");
  if (thread.lastMsg === undefined) return;
  thread.land(thread.lastMsg);
  thread.flash(thread.lastMsg);
};
for (const { dir, b } of moves) b.onclick = () => step(dir);
followButton.onclick = () => {
  if (follow && !paused) setFollow(false);
  else {
    setFollow(true);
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
  seek(((e.clientX - r.left) / r.width) * VT, "jump");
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
// キー: Space で再生と止める、矢印で次と前の通。ボタンや一覧の行がキーを受けているときは、取らない。
// 再生が終わった後の Space は、会話の列のスクロールに任せる
document.addEventListener("keydown", (e) => {
  const at = e.target;
  if (at instanceof HTMLElement && at !== column && at.matches("button, input, select, textarea, [tabindex]")) return;
  if (e.code === "Space" && V < VT) {
    e.preventDefault();
    playButton.click();
  }
  if (e.code === "ArrowRight") step(1);
  if (e.code === "ArrowLeft") step(-1);
});

// ---- 始め ----
document.title = `Replay: ${TL.workflow} ${TL.run}`;
need("#title").textContent = TL.workflow;
need("#status").textContent = TL.status;
need("#status").classList.toggle("bad", TL.status !== "completed");
need("#failure").textContent = TL.failure ?? "";
need("#when").textContent = `started ${TL.started.replace("T", " ").replace(/\.\d+Z$/, " UTC")}`;
seek(0, "open");
setPlaying(true);
// リンクで、時刻とステップを指して開ける: #t=<秒>&node=<id>
const hash = new URLSearchParams(location.hash.slice(1));
if (hash.has("t") || hash.has("node")) {
  setPlaying(false);
  seek(toV(Number(hash.get("t") ?? 0) * 1000), "open");
  const n = byId.get(hash.get("node") ?? "");
  if (n !== undefined) pick(n);
}
requestAnimationFrame((at) => {
  last = at;
  requestAnimationFrame(tick);
});
