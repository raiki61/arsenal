// 実行の再生のページの、ページの中のスクリプトの入口。ブラウザの中で動く。殻（index.html）が読み、まとめて 1 枚に入る。
// ページに埋めたデータ（state.ts の Data）を読み、再生の状態（player.ts）と描く所（view.ts）を作り、操作をつなぐ。操作は、状態を変えてから描かせる。見た目と動きは、オーナーが選んだデザイナーの試作のまま。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import { type Played, Player } from "./player";
import { clockOf, type Data, type Dir, over, spokenAt } from "./state";
import { need, view } from "./view";

const DATA = JSON.parse(need("#data").textContent ?? "") as Data;
const TL = DATA.timeline;
const player = new Player(TL.steps, TL.total);
const { VT, toV } = player.paced;

// 時刻を動かす。fresh は、再生と ‹ msg・msg › で進めたか（出た出来事に、出てくる動きを付ける）
const seek = (to: number, fresh: boolean) => page.moved(player.seek(to, fresh), fresh);
// ステップを選ぶ。動いていないステップなら、ワークフローが使った答え（スクリプトなら出力）の頭に着く。マウスで選んだら、キーの入力（Space、矢印）を会話の列へ移す。キーボードで選んだとき（Enter、Space）は、行に残す
const pick = (n: Played, byMouse: boolean) => {
  player.setFollow(false);
  page.show(n);
  page.paint();
  page.label();
  if (page.thread.answerAt !== undefined && n.mode !== "run") page.thread.land(page.thread.answerAt);
  page.thread.here();
  if (byMouse) column.focus({ preventScroll: true });
};
const page = view(player, { figure: DATA.figure, total: TL.total, ...(TL.cost === undefined ? {} : { cost: TL.cost }) }, clockOf(TL.total), {
  pick,
  hover: (n) => {
    player.hover = n;
    page.paint();
  },
  seek: (v) => seek(v, false),
  follow: () => {
    player.setFollow(true);
    page.paint();
  },
});
const { thread, newer, buttons } = page;
const column = thread.column;

newer.onclick = () => {
  thread.toBottom();
  player.paused = false;
  newer.hidden = true;
  page.paint();
};
// 読み手が上へ戻したら、Follow を止め（paused）、一番下まで戻したら続ける。スクリプトが動かした分（mine）では止めない
column.addEventListener("scroll", () => {
  if (thread.scrolled()) player.paused = player.follow && !thread.pinned;
  if (!player.playing) page.label();
  if (thread.pinned) newer.hidden = true;
  thread.here();
  page.drawFollow();
});
// 会話の列は、押すとキーの入力を受ける（Space と矢印を、ほかの所に取られない）
column.tabIndex = -1;
column.addEventListener("mousedown", () => column.focus({ preventScroll: true }));
// 押したボタンからフォーカスを外す（Space が、押したボタンをもう 1 度押さない）
document.addEventListener("click", (e) => {
  if (e.target instanceof Element) e.target.closest("button")?.blur();
});
const setPlaying = (on: boolean) => {
  player.playing = on;
  page.label();
};
const togglePlay = () => {
  if (player.V >= VT) {
    seek(0, false);
    player.setFollow(true);
    page.paint();
  }
  setPlaying(!player.playing);
};
buttons.play.onclick = togglePlay;
let last = 0;
const tick = (at: number) => {
  const dt = Math.min(100, at - last);
  if (player.playing) {
    seek(player.V + dt * player.speed, true);
    page.flight(dt);
    if (player.V >= VT) setPlaying(false);
  }
  last = at;
  requestAnimationFrame(tick);
};
// 見ているステップの、次か前の通へ飛ぶ。着いた通の頭に合わせ、一瞬だけ光らせる
const step = (dir: Dir) => {
  if (over(player.shown)) {
    const to = thread.neighbour(dir);
    if (to !== undefined) {
      thread.land(to);
      thread.flash(to);
    }
    page.label();
    return;
  }
  const t = spokenAt(player.shown?.items ?? [], player.T, dir);
  if (t === undefined) return;
  setPlaying(false);
  seek(toV(t) + 0.001, true);
  if (thread.lastMsg === undefined) return;
  thread.land(thread.lastMsg);
  thread.flash(thread.lastMsg);
};
for (const { dir, b } of buttons.moves) b.onclick = () => step(dir);
buttons.follow.onclick = () => {
  if (player.follow && !player.paused) player.setFollow(false);
  else {
    player.setFollow(true);
    page.paint();
    thread.toBottom();
    newer.hidden = true;
  }
  page.paint();
};
const speeds = [...document.querySelectorAll<HTMLElement>("[data-sp]")];
for (const b of speeds)
  b.onclick = () => {
    player.speed = Number(b.dataset.sp);
    for (const x of speeds) x.classList.toggle("on", x === b);
  };
// キー: Space で再生と止める、矢印で次と前の通。ページか会話の列がキーを受けているときだけ（ボタンや一覧の行がキーを受けているときは、取らない）。
// 再生が終わった後の Space は、会話の列のスクロールに任せる
document.addEventListener("keydown", (e) => {
  const free = e.target === document.body || e.target === column || e.target === document.documentElement;
  if (!free) return;
  if (e.code === "Space" && player.V < VT && !e.shiftKey) {
    e.preventDefault();
    togglePlay();
  }
  if (e.code === "ArrowRight") step(1);
  if (e.code === "ArrowLeft") step(-1);
});
// Fit map で、図を全体が入る値に戻す。欄の大きさが変わったら、読み手が図を動かしていなければ、合わせ直す（ページを開いたときは、ビューアがまだ大きさを持たないことがある）
need<HTMLElement>("#fit").onclick = page.fit;
new ResizeObserver(page.resized).observe(page.left);

// ---- 始め ----
need("#title").textContent = TL.workflow;
need("#status").textContent = TL.status;
need("#status").classList.toggle("bad", TL.status !== "completed");
need("#failure").textContent = TL.failure ?? "";
need("#when").textContent = `started ${TL.started.replace("T", " ").replace(/\.\d+Z$/, " UTC")}`;
page.fit();
seek(0, false);
setPlaying(true);
// リンクで、時刻とステップを指して開ける: #t=<秒>&node=<id>
const hash = new URLSearchParams(location.hash.slice(1));
if (hash.has("t") || hash.has("node")) {
  setPlaying(false);
  seek(toV(Number(hash.get("t") ?? 0) * 1000), false);
  const n = player.find(hash.get("node"));
  if (n !== null) pick(n, false);
}
requestAnimationFrame((at) => {
  last = at;
  requestAnimationFrame(tick);
});
