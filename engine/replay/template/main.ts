// 実行の再生のページの、ページの中のスクリプトの入口。ブラウザの中で動く。殻（index.html）が読み、まとめて 1 枚に入る。
// ページに埋めたデータ（state.ts の Data）を読み、再生の状態（player.ts）と描く所（view.ts）を作り、操作をつなぐ。操作は、状態を変えてから描かせる。見た目と動きは、オーナーが選んだデザイナーの試作のまま。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import { need } from "./dom";
import { Player } from "./player";
import { clockOf, type Data, type Dir, over, type Played, spokenAt } from "./state";
import { view } from "./view";

const DATA = JSON.parse(need("#data").textContent ?? "") as Data;
const TL = DATA.timeline;
const player = new Player(TL.steps, TL.total);
const { VT, toV } = player.paced;

// 時刻を動かす。fresh は、再生と ‹ msg・msg › で進めたか（出た出来事に、出てくる動きを付ける）
const seek = (to: number, fresh: boolean) => {
  page.moved(player.seek(to, fresh), fresh);
  paint();
  page.label();
};
// 再生の状態を、いまの時刻と実時間で決め直してから描く
const paint = () => {
  player.update(performance.now());
  page.paint();
};
// ステップを選ぶ。マウスで選んだら、キーの入力（Space、矢印）を会話の列へ移す。キーボードで選んだとき（Enter、Space）は、行に残す。
// 図を広げていたら、選んだステップの会話が見えるように、元の配置に戻す
const pick = (n: Played, byMouse: boolean) => {
  page.widen(false);
  player.pick(n);
  player.update(performance.now());
  page.picked(n);
  if (byMouse) column.focus({ preventScroll: true });
};
// 読み手が Follow を入れる（Follow のボタンか、まだ何も出ていないステップの「Follow the run」）
const followAgain = () => {
  player.setFollow(true);
  paint();
};
const page = view(player, DATA, clockOf(TL.total), {
  pick,
  hover: (n) => {
    player.hover = n;
    paint();
  },
  seek: (v) => seek(v, false),
  follow: followAgain,
});
const { thread, buttons } = page;
const column = thread.column;

thread.below.onclick = () => {
  thread.toBottom();
  player.paused = false;
  paint();
};
// 読み手が上へ戻したら、Follow を止め（paused）、一番下まで戻したら続ける。スクリプトが動かした分（mine）では止めない
column.addEventListener("scroll", () => {
  if (thread.scrolled()) player.paused = player.follow && !thread.pinned;
  if (!player.playing) page.label();
  thread.here();
  page.drawFollow();
});
// 会話の列は、押すとキーの入力を受ける（Space と矢印を、ほかの所に取られない）
column.tabIndex = -1;
column.addEventListener("mousedown", () => column.focus({ preventScroll: true }));
// 押したボタンからフォーカスを外す（Space が、押したボタンをもう 1 度押さない）。図を広げるボタンをキーボードで押したときは残す（変わった名前が読み上げられ、同じキーで戻せる）
document.addEventListener("click", (e) => {
  const b = e.target instanceof Element ? e.target.closest("button") : null;
  if (b !== buttons.expand || e.detail > 0) b?.blur();
});
const setPlaying = (on: boolean) => {
  player.playing = on;
  page.label();
};
const togglePlay = () => {
  if (player.V >= VT) {
    seek(0, false);
    followAgain();
  }
  setPlaying(!player.playing);
};
buttons.play.onclick = togglePlay;
let last = 0;
const tick = (at: number) => {
  const dt = Math.min(100, at - last);
  if (player.playing) {
    seek(player.V + dt * player.speed, true);
    if (player.V >= VT) setPlaying(false);
  }
  // 線を渡る札は、再生が終わった後も、渡り終えるまで進める（止めると、渡しきらない札が線の上に残る）
  if (player.playing || player.V >= VT) page.flight(dt);
  last = at;
  requestAnimationFrame(tick);
};
// 見ているステップの、次か前の通へ飛ぶ。着いた通の頭に合わせ、一瞬だけ光らせる
const step = (dir: Dir) => {
  if (page.wide()) return; // 会話の列が見えない間は、矢印のキーでも送らない
  if (over(player.shown)) {
    page.land(thread.neighbour(dir));
    page.label();
    return;
  }
  const t = spokenAt(player.shown?.items ?? [], player.T, dir);
  if (t === undefined) return;
  setPlaying(false);
  seek(toV(t) + 0.001, true);
  page.land(thread.lastMsg);
};
for (const { dir, b } of buttons.moves) b.onclick = () => step(dir);
buttons.follow.onclick = () => {
  if (player.follow && !player.paused) {
    player.setFollow(false);
    paint();
    return;
  }
  followAgain();
  thread.toBottom();
};
for (const b of buttons.speeds)
  b.onclick = () => {
    player.speed = Number(b.dataset.sp);
    page.label();
  };
// キー: Space で再生と止める、矢印で次と前の通。ページか会話の列がキーを受けているときだけ（ボタンや一覧の行がキーを受けているときは、取らない）。
// 再生が終わった後の Space は、会話の列のスクロールに任せる
// Esc は、どこがキーを受けていても、広げた図を元の配置に戻す
document.addEventListener("keydown", (e) => {
  if (e.code === "Escape") page.widen(false);
  const free = e.target === document.body || e.target === column || e.target === document.documentElement;
  if (!free) return;
  if (e.code === "Space" && player.V < VT && !e.shiftKey) {
    e.preventDefault();
    togglePlay();
  }
  if (e.code === "ArrowRight") step(1);
  if (e.code === "ArrowLeft") step(-1);
});
buttons.expand.onclick = () => page.widen(!page.wide());
// Fit map で、図を全体が入る値に戻す
need<HTMLElement>("#fit").onclick = page.fit;

// ---- 始め ----
page.fit();
seek(0, false);
setPlaying(true);
// リンクで、時刻とステップを指して開ける: #t=<秒>&node=<id>。秒が数でなければ、始まりから
const hash = new URLSearchParams(location.hash.slice(1));
if (hash.has("t") || hash.has("node")) {
  setPlaying(false);
  const s = Number(hash.get("t") ?? 0);
  seek(toV(Number.isFinite(s) ? s * 1000 : 0), false);
  const n = player.find(hash.get("node"));
  if (n !== null) pick(n, false);
}
requestAnimationFrame((at) => {
  last = at;
  requestAnimationFrame(tick);
});
