// 実行の再生のページの中のスクリプト。ブラウザの中で動く。page.ts が、この関数を字にして、HTML の script に埋める（HTML は 1 枚で完結させる）。
// ここに書く訳: 文字列の中に書くと、整形も、静的検査も、型の検査も当たらないため。関数の外の物（読み込んだ物、このファイルのほかの値）は、字にしたときに付いて来ないので、使わない（型だけは使ってよい。字にすると消える）。
// 記録の出来事 1 件を会話の列の部品にする所は message.ts にあり、page.ts が、その返す物を引数 m として渡す。
// 作り: 画面の状態（いまの時刻、再生中か、見せているステップ、追従しているか）を 1 か所に持ち、paint が、状態からステップごとの状態を決めてから、部品ごとに描く（図、一覧、上の帯、下の時間の線）。
// 会話の列は、見せているステップを替えたときに作り直し、時刻が進んだときは、出た出来事を足す。
// 左は名前の箱の図（page.ts が描く）で、ここが書くのは状態だけ（箱の状態の色と、名前の下の行、出力が線を渡る札）。右は、選んだステップの出来事を時刻の順に、文を切らずに並べる。
// 再生は時刻に比例させず、出来事ごとに進める。記録の無い間は縮め、発言の所では字数に応じて止まる。出力が渡る線の道筋は、ページに埋めたデータ（流れの図を組む関数の返す値）から引く。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import type { Edge, Point } from "../figure/figure";
import type { Message } from "./message";
import type { Item, Step, Timeline } from "./timeline";

export type Data = { timeline: Timeline; edges: Edge[] }; // edges は、名前の箱の図の線

export function player(m: Message): void {
  // ---- 再生の速さ。1 か所にまとめる ----
  const PLAY = {
    maxGapMs: 2500, // 記録の無い間は、長くてもこれだけにして流す
    readBaseMs: 1200, // 発言の所で、これだけ止まり、
    readPerCharMs: 1.2, // 字数 1 つにつき、これだけ足す。上限は
    readMaxMs: 5000,
    flightMs: 1400, // 出力が線を渡る時間（1×）
    squeezedLabelMs: 20000, // これより長く縮めた間には、帯に印を付ける
    holdMs: 3500, // 追っているステップが再生の中で済んだら、答えを、これだけ（実時間）見せてから次へ移る
  };
  const { make } = m;
  const need = <T extends Element>(selector: string): T => {
    const found = document.querySelector<T>(selector);
    if (found === null) throw new Error(`replay: ${selector} is missing`);
    return found;
  };
  const DATA = JSON.parse(need("#data").textContent ?? "") as Data;
  const TL = DATA.timeline;
  const shape = (name: string, attrs: Record<string, string | number>, parent: Element) => {
    const n = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    parent.append(n);
    return n;
  };
  // 時刻は 分:秒 で出す。10 秒に満たない実行は、分:秒 では全部が 00:00 になるので、秒を小数 1 桁で出す（失敗した実行は 0.125 秒だった）
  const clock = (ms: number) => {
    if (TL.total < 10000) return `${(Math.max(0, ms) / 1000).toFixed(1)}s`;
    const s = Math.max(0, Math.floor(ms / 1000));
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  };
  const thread = need<HTMLElement>("#thread");
  const jumps = need<HTMLElement>("#jump");
  const newer = need<HTMLElement>("#newer");
  const lanes = need<HTMLElement>("#lanes");

  // ---- ステップ: 記録（Step）に、画面の部品と、時刻から決まる状態を足した物 ----
  type Mode = "wait" | "run" | "done" | "fail" | "skip";
  type View = Step & {
    box: SVGGElement; // 図の箱と、その名前の下の行
    sub: Element;
    row: HTMLElement; // 一覧の行と、その最後の出来事と状態の字
    last: HTMLElement;
    st: HTMLElement;
    bar?: HTMLElement; // 下の時間の線の棒
    seen: Item[]; // いまの時刻までに出た出来事
    line: string; // 一覧の行の、最後の出来事
    outAt: number; // 答えか出力が出た時刻。出さないステップは Infinity
    mode: Mode;
    settled: boolean; // 追っているときに、済んだのを見届けたか（見届けたら、答えを見せて止まるのを、もうしない）
  };
  const boxes = new Map([...document.querySelectorAll<SVGGElement>("#map .box")].map((g) => [g.dataset.step, g]));
  const roster = need<HTMLElement>("#roster");
  const steps: View[] = TL.steps.map((s) => {
    const box = boxes.get(s.id);
    if (box === undefined) throw new Error(`replay: the box of ${s.id} is missing`);
    const sub = box.querySelector(".sub");
    if (sub === null) throw new Error(`replay: the box of ${s.id} has no second line`);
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
    const outAt = Math.min(...s.items.flatMap((it) => (it.k === "answer" || it.k === "out" ? [it.t] : [])));
    const n: View = { ...s, box, sub, row, last, st, seen: [], line: "", outAt, mode: "wait", settled: false };
    box.addEventListener("click", () => pick(n));
    box.addEventListener("mouseenter", () => hovering(n));
    box.addEventListener("mouseleave", () => hovering(null));
    row.addEventListener("keydown", (e) => {
      if (e.key === "Enter") pick(n);
    });
    // マウスで選んだら、キーの入力（Space、矢印）を会話の列へ移す。キーボードで選んだとき（Enter）は、行に残す
    row.onclick = (e) => {
      pick(n);
      if (e.detail > 0) thread.focus({ preventScroll: true });
    };
    row.onmouseenter = () => hovering(n);
    row.onmouseleave = () => hovering(null);
    return n;
  });
  const byId = new Map(steps.map((s) => [s.id, s]));
  const receivers = (n: View) => steps.filter((x) => x.deps.includes(n.id));
  // 失敗したステップは、何も渡していない（渡した先を書かず、入力が届いた数に数えず、線の上も渡らない）
  const delivers = (n: View) => n.state !== "failed";
  const SPOKEN = new Set(["say", "reply", "ask", "skill", "answer", "out", "prompt", "system", "error"]);

  // ---- 時刻: 時計ではなく出来事ごとに進める。記録の無い間は縮め、発言には読む時間を取る。V は縮めた時刻、T は実行の時刻 ----
  const queue = steps.flatMap((n) => n.items.map((it) => ({ n, it }))).sort((a, b) => a.it.t - b.it.t);
  const marks = [...new Set([0, TL.total, ...queue.map((q) => q.it.t), ...steps.flatMap((n) => [n.from, n.to]).filter((t): t is number => t !== undefined)])].sort((a, b) => a - b);
  const dwell = new Map<number, number>();
  for (const { it } of queue)
    if (it.k === "say" || it.k === "reply" || it.k === "answer")
      dwell.set(it.t, Math.max(dwell.get(it.t) ?? 0, Math.min(PLAY.readMaxMs, PLAY.readBaseMs + JSON.stringify(it).length * PLAY.readPerCharMs)));
  const vAt = [0];
  for (let i = 1; i < marks.length; i++) vAt.push((vAt[i - 1] ?? 0) + Math.min((marks[i] ?? 0) - (marks[i - 1] ?? 0), PLAY.maxGapMs) + (dwell.get(marks[i - 1] ?? 0) ?? 0));
  const VT = Math.max(1, vAt.at(-1) ?? 1);
  const lerp = (xs: number[], ys: number[], x: number) => {
    if (xs.length < 2) return ys[0] ?? 0;
    let i = 1;
    while (i < xs.length - 1 && (xs[i] ?? 0) < x) i++;
    const [a, b, ya, yb] = [xs[i - 1] ?? 0, xs[i] ?? 0, ys[i - 1] ?? 0, ys[i] ?? 0];
    return b === a ? yb : ya + (yb - ya) * Math.min(1, Math.max(0, (x - a) / (b - a)));
  };
  const toV = (t: number) => lerp(marks, vAt, t);
  const toT = (v: number) => lerp(vAt, marks, v);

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
  let pinned = true; // 読み手が会話の列の一番下に居るか。居れば、新しい通が来たら下へ送る
  let flights: { c: SVGGElement; points: Point[]; len: number; p: number }[] = [];

  // ---- 状態から決まる物 ----
  const modeOf = (n: View): Mode =>
    n.state === "skipped" ? (T >= (n.from ?? 0) ? "skip" : "wait") : n.from === undefined || T < n.from ? "wait" : n.to === undefined || T < n.to ? "run" : n.state === "failed" ? "fail" : "done";
  const finished = (n: View | null) => n !== null && (n.mode === "done" || n.mode === "fail" || n.mode === "skip");
  // いまの時刻までに、受け取るステップへ答えか出力を渡したか
  const answered = (n: View | undefined) => n !== undefined && delivers(n) && n.outAt <= T;
  // 追っているときに見せるステップ: 見せているステップが動いていればそのまま。ほかは、動いている AI のステップ、動いているステップ、見せているステップ（待ちでなければ）、最後に済んだステップ、最初のステップの順
  const followed = () => {
    if (shown?.mode === "run") return shown;
    const run = steps.filter((n) => n.mode === "run");
    const ended = steps.filter((n) => n.mode === "done" || n.mode === "fail");
    return run.find((n) => n.kind === "agent") ?? run[0] ?? (shown !== null && shown.mode !== "wait" ? shown : ended.at(-1)) ?? steps[0];
  };
  // 選んだ・マウスが乗ったステップの印の class。一覧の行と、図の箱で使う
  const lit = (n: View) => `${n === shown ? " sel" : ""}${n === hover ? " hot" : ""}`;
  // 状態の字。一覧の行と右の列の見出しは stateText、図の箱の名前の下の行は badge（待っている間は、届いた入力の数）
  const elapsed = (n: View) => clock(T - (n.from ?? 0));
  const mark = (n: View) => (n.mode === "fail" ? "✕" : "✓");
  const stateText = (n: View) => (n.mode === "wait" ? "waiting" : n.mode === "skip" ? "skipped" : n.mode === "run" ? `● ${elapsed(n)}` : `${mark(n)} ${m.span((n.to ?? 0) - (n.from ?? 0))}`);
  const badge = (n: View) => (n.mode === "wait" ? `${n.deps.filter((d) => answered(byId.get(d))).length}/${n.deps.length}` : n.mode === "run" ? elapsed(n) : n.mode === "skip" ? "skip" : mark(n));

  // ---- 会話の列と、飛び先の一覧 ----
  const GROUPS = ["Answer", "Sent", "Sub-agents", "Calls"] as const;
  const rows = new Map<string, { row: HTMLElement; items: HTMLElement }>(); // 飛び先の一覧の組の行
  const agents = new Map<string, HTMLElement>(); // サブエージェントの番号と、その札
  const targets = new WeakMap<Element, Element>(); // 飛び先の一覧の札と、その飛び先。いま読んでいる所の札を探すのに使う
  const lulls: { node: HTMLElement; n: View; it: Extract<Item, { k: "wait" }> }[] = [];
  let tools: HTMLElement | null = null; // 続く道具の行をまとめる表
  let lastMsg: Element | undefined; // 列の最後の通
  let answerAt: Element | undefined; // ワークフローが使った答え（スクリプトなら出力）の通
  // 列を、スクリプトが動かした所。読み手のスクロールと分けるのに使う（読み手が上へ戻したときだけ、Follow を止める）
  let mine = -1;
  const scrollTo = (top: number) => {
    thread.scrollTop = top;
    mine = thread.scrollTop;
  };
  const toBottom = () => {
    scrollTo(thread.scrollHeight);
    pinned = true;
  };
  const reveal = (node: Element) => {
    thread.scrollTop += node.getBoundingClientRect().top - thread.getBoundingClientRect().top;
  };
  // 着いた所を見せる: 列の上の端に合わせ、下へは送らない
  const land = (node: Element) => {
    reveal(node);
    pinned = false;
    here();
  };
  // 一瞬だけ光らせる。続けて同じ通に着いたときも、光らせ直す
  const flash = (node: Element) => node.animate([{ background: "#eef2ff" }, { background: "transparent" }], { duration: 1200, easing: "ease-out" });
  const link = (text: string, at: Element, cls: string) => {
    const b = make("button", cls, text);
    targets.set(b, at);
    b.onclick = () => {
      reveal(at);
      pinned = false;
    };
    return b;
  };
  // 飛び先の一覧: 組ごとの行に札を足す。組の行は、使うときに作り、GROUPS の順に並べる。ans の札は組の先頭に置く。サブエージェントは、番号ごとに 1 つの札にまとめる
  const addJump = (j: ReturnType<Message["render"]>["jumps"][number]) => {
    let found = rows.get(j.group);
    if (found === undefined) {
      const row = make("div", "grp");
      const items = make("span", "gi");
      row.append(make("span", "gl", j.group), items);
      const after = GROUPS.slice(GROUPS.indexOf(j.group) + 1).find((g) => rows.has(g));
      jumps.insertBefore(row, after === undefined ? null : (rows.get(after)?.row ?? null));
      found = { row, items };
      rows.set(j.group, found);
    }
    const b = link(j.text, j.at, j.cls);
    if (j.agent !== undefined) {
      let e = agents.get(j.agent.num);
      if (e === undefined) {
        e = make("span", "ent");
        e.append(m.disc(j.agent), make("span", "", j.agent.name));
        found.items.append(e);
        agents.set(j.agent.num, e);
      }
      e.append(b);
    } else if (j.cls === "ans") found.items.prepend(b);
    else found.items.append(b);
  };
  // 会話の列と、飛び先の一覧を空にする
  const clear = () => {
    thread.textContent = "";
    jumps.textContent = "";
    rows.clear();
    agents.clear();
    lulls.length = 0;
    tools = null;
    lastMsg = undefined;
    answerAt = undefined;
  };
  // n の i 番目に出た出来事を、列に足す。fresh は、いま出た物（出てくる動きを付ける）
  const put = (n: View, i: number, fresh: boolean) => {
    const it = n.seen[i];
    if (it === undefined) return undefined;
    const prev = n.seen[i - 1];
    const d = m.render(n, it, { to: delivers(n) ? receivers(n).map((x) => x.id) : [], delivers: delivers(n), clock, prev });
    const add = (node: HTMLElement) => {
      if (fresh) node.classList.add("new");
      thread.append(node);
    };
    if (d.kind === "tool") {
      if (prev?.k !== "tool" || tools === null) {
        tools = make("div", "tools");
        add(tools);
      }
      tools.append(d.node);
    } else add(d.node);
    if (d.kind === "msg") lastMsg = d.node;
    if (d.kind === "lull" && it.k === "wait") lulls.push({ node: d.node, n, it });
    for (const j of d.jumps) {
      addJump(j);
      if (j.cls === "ans") answerAt = j.at;
    }
    return d.node;
  };
  // 見せるステップを替え、会話の列を作り直す
  const show = (n: View) => {
    shown = n;
    clear();
    need("#tName").textContent = n.id;
    for (let i = 0; i < n.seen.length; i++) put(n, i, false);
    toBottom();
    newer.hidden = true;
    for (const x of steps) x.bar?.classList.toggle("sel", x === n);
    n.box.scrollIntoView({ block: "nearest", inline: "nearest" }); // 図が欄に入らず送れるときは、見せているステップの箱を欄の中へ送る
  };
  // 飛び先の一覧で、いま読んでいる所（列の上の端を越えた、一番下の飛び先）の札を、藍の地にする
  const here = () => {
    const top = thread.getBoundingClientRect().top + 60;
    let at: { b: Element; y: number } | undefined;
    for (const b of jumps.querySelectorAll("button")) {
      b.classList.remove("here");
      const y = targets.get(b)?.getBoundingClientRect().top;
      if (y !== undefined && y <= top && (at === undefined || y >= at.y)) at = { b, y };
    }
    at?.b.classList.add("here");
  };

  // ---- 図: 箱の状態と、出力が線の上を受け取るステップへ渡る札（線の折れ目は、データから引く） ----
  const flying = need<SVGGElement>("#flights");
  const length = (points: Point[]) => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - (points[i]?.x ?? 0), p.y - (points[i]?.y ?? 0)), 0);
  const along = (points: Point[], d: number): Point => {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1] ?? { x: 0, y: 0 }, points[i] ?? { x: 0, y: 0 }];
      const seg = Math.hypot(b.x - a.x, b.y - a.y);
      if (d <= seg) return { x: a.x + ((b.x - a.x) * d) / Math.max(seg, 1e-9), y: a.y + ((b.y - a.y) * d) / Math.max(seg, 1e-9) };
      d -= seg;
    }
    return points.at(-1) ?? { x: 0, y: 0 };
  };
  const fly = (n: View) => {
    for (const to of receivers(n)) {
      const edge = DATA.edges.find((e) => e.from === n.id && e.to === to.id);
      if (edge === undefined) continue;
      const c = shape("g", { class: "flight" }, flying) as SVGGElement;
      shape("rect", { x: -26, y: -10, width: 52, height: 20, rx: 10 }, c);
      shape("text", { y: 4 }, c).textContent = "output";
      flights.push({ c, points: edge.points, len: length(edge.points), p: 0 });
    }
  };
  const moveFlights = (dt: number) => {
    flights = flights.filter((f) => {
      f.p += (dt * speed) / PLAY.flightMs;
      if (f.p >= 1) {
        f.c.remove();
        return false;
      }
      const pt = along(f.points, f.len * f.p);
      f.c.setAttribute("transform", `translate(${pt.x},${pt.y})`);
      return true;
    });
  };
  const drawFigure = () => {
    for (const n of steps) {
      n.box.setAttribute("class", `box ${n.mode}${lit(n)}`);
      n.sub.textContent = n.mode === "done" ? "" : badge(n);
    }
  };

  // ---- 一覧 ----
  const drawRoster = () => {
    for (const n of steps) {
      n.row.className = `row ${n.mode} ${n.kind}${lit(n)}`;
      // 一覧の行の、最後の出来事。「名前 数」の組の中では折り返さず、「 · 」でだけ折り返す
      n.last.textContent =
        n.mode === "wait"
          ? ""
          : n.line
              .split(" · ")
              .map((x) => x.replace(/ /g, " "))
              .join(" · ");
      n.st.textContent = n.mode === "wait" ? "" : stateText(n);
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
    out.state.textContent = shown === null ? "" : `${stateText(shown)}${shown.seen.length < shown.items.length ? `  ·  showing up to +${clock(T)}` : ""}`;
    out.live.textContent = String(steps.filter((n) => n.mode === "run").length);
    out.cost.textContent = TL.cost !== undefined && T >= TL.total ? `$${TL.cost.toFixed(2)}` : "—";
    for (const w of lulls) {
      const { on, text } = m.lull(w.n, w.it, T);
      w.node.classList.toggle("live", on);
      w.node.textContent = text;
    }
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
  for (let i = 1; i < marks.length; i++) {
    const gap = (marks[i] ?? 0) - (marks[i - 1] ?? 0);
    if (gap <= PLAY.squeezedLabelMs) continue;
    const g = make("div", "gap");
    g.title = `${m.span(gap)} of silence squeezed`;
    g.style.left = `${(((vAt[i - 1] ?? 0) + ((vAt[i] ?? 0) - (vAt[i - 1] ?? 0)) / 2) / VT) * 100}%`;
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
    for (const n of steps) n.mode = modeOf(n);
    // Follow で見ているステップが再生の中で済んだら、答えを PLAY.holdMs だけ見せてから移る
    if (follow && shown !== null && finished(shown) && !shown.settled) {
      shown.settled = true;
      holdUntil = playing ? performance.now() + PLAY.holdMs : 0;
    }
    if (follow && !paused && performance.now() >= holdUntil) {
      const want = followed();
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
    n.line = m.summary(n, it) ?? n.line;
    if ((it.k === "answer" || it.k === "out") && delivers(n) && fresh && playing) fly(n);
    if (shown !== n) return;
    // 一番下に居る読み手だけを、新しい通へ送る。上へ戻して読んでいる人は動かさず、「↓ Newest」を出す（読んでいる所から引きはがすと、読めなかった）
    // Follow で見ている AI が答えたら、答えの頭に合わせる（済んだ後、答えを PLAY.holdMs だけ見せる）
    const was = pinned;
    const node = put(n, n.seen.length - 1, fresh);
    if (was && follow && fresh && it.k === "answer" && node !== undefined) {
      reveal(node);
      scrollTo(thread.scrollTop);
      flash(node);
    } else if (was) toBottom();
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
      for (const f of flights) f.c.remove();
      flights = [];
      holdUntil = 0;
      shown = null;
      clear();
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
    if (answerAt !== undefined && n.mode !== "run") land(answerAt);
    label();
  }
  newer.onclick = () => {
    toBottom();
    paused = false;
    newer.hidden = true;
    paint();
  };
  // 読み手が上へ戻したら、Follow を止め（paused）、一番下まで戻したら続ける。スクリプトが動かした分（mine）では止めない
  thread.addEventListener("scroll", () => {
    pinned = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 48;
    if (Math.abs(thread.scrollTop - mine) >= 2) paused = follow && !pinned;
    if (pinned) newer.hidden = true;
    here();
    label();
    drawFollow();
  });
  // 会話の列は、押すとキーの入力を受ける（Space と矢印を、ほかの所に取られない）
  thread.tabIndex = -1;
  thread.addEventListener("mousedown", () => thread.focus({ preventScroll: true }));
  const playButton = need<HTMLElement>("#play");
  // 見ているステップの、次か前の通。済んだステップでは、時刻を変えず、会話の中の位置で探す。
  // 列の上の端から 24px までに頭がある通は、もう見えているので飛ばす
  const neighbour = (dir: number) => {
    const top = thread.getBoundingClientRect().top;
    const all = [...thread.querySelectorAll(".msg")];
    if (dir < 0) return all.findLast((x) => x.getBoundingClientRect().top < top - 24);
    if (thread.scrollHeight - thread.scrollTop - thread.clientHeight < 4) return undefined;
    return all.find((x) => x.getBoundingClientRect().top > top + 24);
  };
  // 動いているステップでは、次か前の発言の時刻
  const spokenAt = (dir: number) => {
    const ts = (shown?.items ?? []).filter((it) => SPOKEN.has(it.k)).map((it) => it.t);
    return dir > 0 ? ts.find((x) => x > T) : ts.findLast((x) => x < T - 1);
  };
  const moves = [
    { dir: 1, b: need<HTMLButtonElement>("#next"), none: "No later message in" },
    { dir: -1, b: need<HTMLButtonElement>("#prev"), none: "No earlier message in" },
  ].map((x) => ({ ...x, tip: x.b.title }));
  // 再生のボタンの字は、動かした後にも直す（終わりから戻したのに Restart のままだった）。‹ msg と msg › は、行く先が無ければ押せなくする
  function label() {
    playButton.textContent = playing ? "❚❚ Pause" : V >= VT ? "↺ Restart" : "▶ Play";
    for (const { dir, b, none, tip } of moves) {
      b.disabled = shown === null || (finished(shown) ? neighbour(dir) === undefined : spokenAt(dir) === undefined);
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
      moveFlights(dt);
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
      const to = neighbour(dir);
      if (to !== undefined) {
        land(to);
        flash(to);
      }
      label();
      return;
    }
    const t = spokenAt(dir);
    if (t === undefined) return;
    setPlaying(false);
    seek(toV(t) + 0.001, "step");
    if (lastMsg === undefined) return;
    land(lastMsg);
    flash(lastMsg);
  };
  for (const { dir, b } of moves) b.onclick = () => step(dir);
  followButton.onclick = () => {
    if (follow && !paused) setFollow(false);
    else {
      setFollow(true);
      toBottom();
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
    if (at instanceof HTMLElement && at !== thread && at.matches("button, input, select, textarea, [tabindex]")) return;
    if (e.code === "Space" && V < VT) {
      e.preventDefault();
      playButton.click();
    }
    if (e.code === "ArrowRight") step(1);
    if (e.code === "ArrowLeft") step(-1);
  });

  // ---- 始め ----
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
}
