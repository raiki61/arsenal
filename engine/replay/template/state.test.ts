// 再生のページの、時刻とステップの状態の計算（state.ts）と、線の引き当て（リポジトリの全部のワークフローの流れの図で見る）のテスト。画面は、ブラウザを動かす道具を入れていないので見ない（page.test.ts と同じ訳）。
import { expect, test } from "bun:test";
import { join } from "node:path";
import { workflowNames } from "../../figure/figure";
import { load } from "../../figure/load";
import { type Calls, type Item, type Step, timeline } from "../timeline";
import { Player } from "./player";
import { arrived, carry, clockOf, followed, followState, handed, lineOf, modeOf, PLAY, type Played, pace, pill, playLabel, spokenAt, stateText } from "./state";

const base: Pick<Step, "deps" | "kind" | "items"> = { deps: [], kind: "exec", items: [] };

test("記録の無い長い間は縮め、発言の所では読む時間を取り、縮めた時刻と実行の時刻を行き来できる", () => {
  const steps = [
    { ...base, id: "a", state: "done", from: 0, to: 60000, items: [{ t: 60000, k: "out", text: "x" }] },
    { ...base, id: "b", kind: "agent", state: "done", from: 60000, to: 61000, items: [{ t: 61000, k: "say", text: "hi" }] },
  ] satisfies Step[];
  const { VT, toV, toT, squeezed } = pace(steps, 61000);
  expect(toV(60000)).toBe(PLAY.maxGapMs); // 60 秒の間は、PLAY.maxGapMs に縮む
  expect(VT).toBe(PLAY.maxGapMs + 1000); // 最後の発言の読む時間は、その後に間が無いので足さない
  expect(toT(toV(60500))).toBe(60500);
  expect(squeezed).toEqual([{ at: (PLAY.maxGapMs / 2 / VT) * 100, ms: 60000 }]); // 20 秒より長い間にだけ、帯に印
});

test("ステップの状態は時刻で決まり、追っているときは動いている AI のステップを見せる", () => {
  const { steps } = new Player(
    [
      { ...base, id: "a", state: "done", from: 0, to: 1000, items: [{ t: 1000, k: "out", text: "x" }] },
      { ...base, id: "b", deps: ["a"], kind: "agent", state: "failed", from: 1000, to: 3000, items: [{ t: 2000, k: "answer", value: {} }] },
      { ...base, id: "c", deps: ["a", "b"], state: "skipped", from: 3000 },
    ],
    3000,
  );
  const at = (T: number) => {
    for (const n of steps) n.mode = modeOf(n, T);
    return steps.map((n) => n.mode);
  };
  const clock = clockOf(3000);
  const byId = new Map(steps.map((n) => [n.id, n]));
  const [a, b, c] = steps as [Played, Played, Played];
  expect(at(500)).toEqual(["run", "wait", "wait"]);
  expect(pill(c, 500, clock, arrived(c, 500, byId))).toBe("0/2");
  expect(at(1500)).toEqual(["done", "run", "wait"]);
  expect([pill(c, 1500, clock, arrived(c, 1500, byId)), pill(a, 1500, clock, arrived(a, 1500, byId))]).toEqual(["1/2", "✓"]); // a は出力を渡した
  expect(followed(steps, a)).toBe(b);
  expect(stateText(b, 1500, clock)).toBe("● 0.5s"); // 10 秒に満たない実行は、秒を小数 1 桁で
  expect(at(3000)).toEqual(["done", "fail", "skip"]);
  expect([pill(b, 3000, clock, arrived(b, 3000, byId)), pill(c, 3000, clock, arrived(c, 3000, byId))]).toEqual(["✕", "skip"]);
  expect([stateText(b, 3000, clock), stateText(c, 3000, clock)]).toEqual(["✕ 2s", "skipped"]);
  expect(followed(steps, c)).toBe(c); // 待ちでなければ、見せているステップのまま
  expect(arrived(c, 3000, byId)).toBe(1); // 失敗したステップ（b）は、答えを出していても、渡していない
});

test("時刻を戻したら、出た出来事を空にしてから、戻した時刻までを出し直す", () => {
  const player = new Player(
    [
      {
        ...base,
        id: "a",
        kind: "agent",
        state: "done",
        from: 0,
        to: 2000,
        items: [
          { t: 500, k: "say", text: "one" },
          { t: 1500, k: "say", text: "two" },
        ],
      },
    ],
    2000,
  );
  const [a] = player.steps as [Played];
  player.seek(player.paced.VT, false);
  expect(a.seen.length).toBe(2);
  const back = player.seek(player.paced.toV(1000), false);
  expect([back.back, a.seen.map((it) => it.t), back.arrived.length]).toEqual([true, [500], 1]);
});

// 使わなかった答えは、同じ会話を続ける 2 つ目の AI のノードに代わられた答えと、答えを 2 回出した AI の 1 回目（timeline.ts は、どちらも used: false にする）。決められない答え（used が無い）は渡した物にする
test.each([
  ["使わなかった答えは、受け取るステップへ渡らず、入力が届いた数に数えない", false, 2000],
  ["使ったか決められない答えは、渡した物にする", undefined, 1000],
])("%s", (_, used, out) => {
  const player = new Player(
    [
      {
        ...base,
        id: "a",
        kind: "agent",
        state: "done",
        from: 0,
        to: 3000,
        items: [
          { t: 1000, k: "answer", value: {}, ...(used === undefined ? {} : { used }) },
          { t: 2000, k: "answer", value: {}, used: true },
        ],
      },
      { ...base, id: "b", deps: ["a"], state: "waiting" },
    ],
    3000,
  );
  const [a, b] = player.steps as [Played, Played];
  expect(handed(a, b)[0]?.t).toBe(out);
  expect([arrived(b, 1500, player.byId), arrived(b, 2000, player.byId)]).toEqual([out <= 1500 ? 1 : 0, 1]);
});

test("繰り返しの中の箱は回ごとに渡すが、繰り返しの外へは最後の回の物が渡る", () => {
  const player = new Player(
    [
      { ...base, id: "in", state: "waiting" },
      {
        ...base,
        id: "g/a",
        deps: ["in"],
        loop: "g",
        state: "done",
        from: 0,
        to: 3000,
        items: [
          { t: 1000, k: "out", text: "1", rounds: [1] },
          { t: 3000, k: "out", text: "2", rounds: [2] },
        ],
      },
      { ...base, id: "g/b", deps: ["g/a"], loop: "g", state: "waiting" },
      { ...base, id: "after", deps: ["g/a"], state: "waiting" },
    ],
    3000,
  );
  const [, a, b, after] = player.steps as [Played, Played, Played, Played];
  expect([arrived(b, 1500, player.byId), arrived(after, 1500, player.byId), arrived(after, 3000, player.byId)]).toEqual([1, 0, 1]);
  expect([b, after].map((to) => handed(a, to).map((it) => it.t))).toEqual([[1000, 3000], [3000]]);
});

// 枠の中の枠: 外の枠 g の 2 回のそれぞれで、内の枠 g/h が 2 回ずつ回る。g/h/a の結果は、g の回ごとに、その回での最後の物だけが g/b へ渡る
const nestedRun = (outs: [number, number[]][]) => {
  const player = new Player(
    [
      { ...base, id: "g/h/a", loop: "g/h", state: "done", from: 0, to: 9000, items: outs.map(([t, rounds]) => ({ t, k: "out", text: String(t), rounds })) },
      { ...base, id: "g/h/c", deps: ["g/h/a"], loop: "g/h", state: "waiting" },
      { ...base, id: "g/b", deps: ["g/h/a"], loop: "g", state: "waiting" },
      { ...base, id: "after", deps: ["g/h/a"], state: "waiting" },
    ],
    9000,
  );
  const [a, ...to] = player.steps as [Played, ...Played[]];
  const counts = (T: number) => to.map((n) => arrived(n, T, player.byId));
  return { a, to, counts };
};
test("枠の中の枠から外の枠の中へは、外の回ごとに、その回での最後の物が渡り、届いた入力の数も、その最初の時点で変わる", () => {
  const { a, to, counts } = nestedRun([
    [1000, [1, 1]],
    [2000, [1, 2]],
    [3000, [2, 1]],
    [4000, [2, 2]],
  ]);
  // 順に、内の枠の中（どの回の物も渡る）、外の枠の中、枠の外（全部の回の最後の物だけが渡る）
  expect([1000, 1999, 2000, 3999, 4000].map(counts)).toEqual([
    [1, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [1, 1, 0],
    [1, 1, 1],
  ]);
  expect(to.map((n) => handed(a, n).map((it) => it.t))).toEqual([[1000, 2000, 3000, 4000], [2000, 4000], [4000]]);
});

test("外の枠の回が並んで動いて出力の時刻が混ざっても、回ごとの最後の物が渡る", () => {
  const { a, to } = nestedRun([
    [1000, [1, 1]],
    [2000, [2, 1]],
    [3000, [1, 2]],
    [4000, [2, 2]],
  ]);
  expect(to.map((n) => handed(a, n).map((it) => it.t))).toEqual([[1000, 2000, 3000, 4000], [3000, 4000], [4000]]);
});

test("枠の中の枠へ渡す物は、外の枠を出ないので回ごとに渡り、枠と名前の頭が同じだけの箱へ渡す物は、枠を出る", () => {
  const step = (id: string, loop?: string): Step => ({ ...base, id, ...(loop === undefined ? {} : { loop }), state: "waiting" });
  const items: Item[] = [1, 2].map((n) => ({ t: n * 1000, k: "out", text: "x", rounds: [n] }));
  const { steps } = new Player([{ ...step("map/more", "map"), items }, step("map/refute/pick", "map/refute"), step("mapped")], 2000);
  const [more, pick, mapped] = steps as [Played, Played, Played];
  expect([pick, mapped].map((to) => handed(more, to).map((it) => it.t))).toEqual([[1000, 2000], [2000]]);
});

// 枠（繰り返しか、呼んだワークフロー）が重なるワークフローで、図に無い線を探して再生が止まった（issue #250）。例を手で並べずに全部のワークフローを見るので、枠を足したときも、ここで見つかる
const root = join(import.meta.dir, "../../..");
test.each(workflowNames(root))("%s の、ステップから、その出力を受け取るステップへの組は、どれも図の線を通る", (name) => {
  const figure = load(root, name);
  // まだ何も動いていない実行の記録で、図のステップの全部を並べる
  const calls: Calls = new Map(figure.frames.map((frame) => [frame.id, []]));
  const { steps } = timeline(
    figure,
    { workflow_name: name, status: "running", inputs: {}, nodes: [], rounds: [] },
    [{ type: "workflow_start", ts: "2026-01-01T00:00:00.000Z", loop: [], fanOut: false }],
    calls,
  );
  const player = new Player(steps, 0);
  const missing = player.steps.flatMap((from) => player.receivers(from).flatMap((to) => (lineOf(figure.edges, from, to) === undefined ? [`${from.id} → ${to.id}`] : [])));
  expect(missing).toEqual([]);
});

test("Follow のボタンは、済んだ実行では押せず、追っている間に上へ戻すと止め、再生のボタンは終わりで始めからにする", () => {
  expect([followState(10, 10, true, false), followState(5, 10, false, true), followState(5, 10, true, true), followState(5, 10, true, false)]).toEqual(["over", "off", "paused", "on"]);
  expect([playLabel(true, 10, 10), playLabel(false, 10, 10), playLabel(false, 5, 10)]).toEqual(["❚❚ Pause", "↺ Restart", "▶ Play"]);
});

test("時刻は、10 秒に満たない実行では秒を小数 1 桁で、ほかは 分:秒 で出す", () => {
  expect([clockOf(9000)(1250), clockOf(9000)(-5)]).toEqual(["1.3s", "0.0s"]);
  expect([clockOf(600000)(65400), clockOf(600000)(-5)]).toEqual(["01:05", "00:00"]);
});

test("次と前の発言の時刻は、発言だけを見る（ツールの行は飛ばす）。前は、いま出ている最後の発言の 1 つ前", () => {
  const items: Step["items"] = [
    { t: 1000, k: "say", text: "a" },
    { t: 1500, k: "tool", name: "Read", line: "x", who: "ai" },
    { t: 3000, k: "say", text: "b" },
  ];
  expect([spokenAt(items, 1200, 1), spokenAt(items, 3000, 1)]).toEqual([3000, undefined]);
  expect([spokenAt(items, 3200, -1), spokenAt(items, 2000, -1)]).toEqual([1000, undefined]);
});

test("追っているステップが再生の中で済んだら、答えを見せてから次へ移り、読み手が選ぶと追うのを止める", () => {
  const player = new Player(
    [
      { ...base, id: "a", kind: "agent", state: "done", from: 0, to: 2000, items: [{ t: 1000, k: "say", text: "hi" }] },
      { ...base, id: "b", kind: "agent", deps: ["a"], state: "done", from: 2000, to: 4000, items: [{ t: 3000, k: "say", text: "yo" }] },
    ],
    4000,
  );
  const [a, b] = player.steps as [Played, Played];
  const { toV } = player.paced;
  player.playing = true;
  player.seek(toV(500), true);
  player.update(0);
  expect(player.shown).toBe(a);
  player.seek(toV(2500), true);
  player.update(100);
  expect([player.shown, player.holdUntil]).toEqual([a, 100 + PLAY.holdMs]); // 済んだ a の答えを見せている
  player.update(100 + PLAY.holdMs);
  expect(player.shown).toBe(b);
  player.pick(a);
  player.update(200 + PLAY.holdMs);
  expect([player.shown, player.follow]).toEqual([a, false]);
});

test("Follow の間は、答えの頭に合わせて一番下でなくなっても、次の発言で下へ送り、記録の無い間の行では送らず、読み手が動かしたときだけ止める", () => {
  // [一番下か, Follow, 読み手が動かしたか（paused）, 再生か ‹ msg・msg › で着いたか（fresh）, 種類, 送り方]
  const table: [boolean, boolean, boolean, boolean, Item["k"], ReturnType<typeof carry>][] = [
    [true, true, false, true, "answer", "align"], // Follow で見ている答えは、頭に合わせる
    [true, true, false, true, "say", "bottom"],
    [true, false, false, true, "answer", "bottom"], // Follow でなければ、答えも頭に合わせず下へ送る
    [true, true, false, false, "answer", "bottom"], // 飛んで着いた答えは、頭に合わせない
    [false, true, false, true, "say", "bottom"], // 頭に合わせた後（一番下でない）に来た発言は、下へ送る（issue #192）
    [false, true, false, false, "tool", "bottom"],
    [false, true, false, true, "answer", "align"],
    [false, true, false, true, "wait", "stay"], // 答えのすぐ後の、記録の無い間の行では、答えの頭から動かさない
    [false, true, true, true, "say", "newer"], // 読み手が動かした間は動かさず、「↓ Newest」を出す
    [false, true, true, true, "answer", "newer"],
    [false, true, true, false, "say", "stay"],
    [false, false, false, true, "say", "newer"],
    [false, false, false, false, "say", "stay"],
  ];
  for (const [pinned, follow, paused, fresh, k, how] of table) expect([pinned, follow, paused, fresh, k, carry(pinned, follow, paused, fresh, k)]).toEqual([pinned, follow, paused, fresh, k, how]);
});
