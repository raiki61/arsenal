// 実行の再生のページの、会話の列と、その上の飛び先の一覧。ブラウザの中で動く。
// 見せているステップの、出た出来事を時刻の順に、文を切らずに並べる。出来事 1 件を部品にするのは message.ts で、ここは、列のどこに置くかと、飛び先の一覧にどう並べるかを決め、列を送る（どう送るかは、state.ts の carry が決める）。
// いつ作り直し、いつ足すか（見せるステップを替えたか、時刻が進んだか）は、使う側が決める。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import type { Item, Step } from "../timeline";
import { make } from "./dom";
import { disc, GROUPS, type Jump, render } from "./message";
import type { Dir } from "./state";
import { lull, waiting } from "./words";

export class Thread {
  private rows = new Map<string, { row: HTMLElement; items: HTMLElement }>(); // 飛び先の一覧の組の行
  private agents = new Map<string, HTMLElement>(); // サブエージェントの番号と、その札
  private targets = new WeakMap<Element, Element>(); // 飛び先の一覧の札と、その飛び先。いま読んでいる所の札を探すのに使う
  private lulls: { node: HTMLElement; n: Step; it: Extract<Item, { k: "wait" }> }[] = [];
  private tools: HTMLElement | null = null; // 続く道具の行をまとめる表
  private hinted: HTMLElement | null = null; // まだ何も出ていないステップの、列の真ん中の 1 行
  private lock = Number.NEGATIVE_INFINITY; // 飛び先の札を押した時刻（実時間）。押した札の印を、送った後のスクロールで動かさない間の始まり
  lastMsg: Element | undefined; // 列の最後の通
  answerAt: Element | undefined; // 受け取るステップへ渡した答え（スクリプトなら出力。state.ts の hands）の通
  pinned = true; // 会話の列が一番下にあるか
  // 列を、スクリプトが動かした所。読み手のスクロールと分けるのに使う（読み手が上へ戻したときだけ、Follow を止める）
  private mine = -1;

  constructor(
    readonly column: HTMLElement,
    private readonly jumps: HTMLElement,
    readonly below: HTMLElement, // 「↓ Newest」のボタン。上へ戻して読んでいる間に新しい通が来たら出し、一番下へ送ったら隠す
    private readonly clock: (ms: number) => string,
  ) {}

  private scrollTo(top: number) {
    this.column.scrollTop = top;
    this.mine = this.column.scrollTop;
  }
  toBottom() {
    this.scrollTo(this.column.scrollHeight);
    this.pinned = true;
    this.below.hidden = true;
  }
  // 「↓ Newest」を出す
  newer() {
    this.below.hidden = false;
  }
  // 着いた通の頭に合わせ、スクリプトが動かした所として覚える（読み手のスクロールに数えない）
  align(node: Element) {
    this.reveal(node);
    this.mine = this.column.scrollTop;
    this.pinned = this.bottomed(); // 同じ時刻に続けて着いた物の送り方を、スクロールの知らせより先に決めるので
  }
  private bottomed() {
    return this.column.scrollHeight - this.column.scrollTop - this.column.clientHeight < 48;
  }
  // 列がスクロールされたとき: 一番下に居るかを決め直し、読み手が動かしたか（スクリプトが動かした所から離れたか）を返す
  scrolled() {
    this.pinned = this.bottomed();
    if (this.pinned) this.below.hidden = true;
    return Math.abs(this.column.scrollTop - this.mine) >= 2;
  }
  // node の頭を、列の上の端に合わせる。通の中の物（送った文の値の塊）なら、その通の頭の行の下に合わせる（頭の行は列の上に止まるので、上の端に合わせると、着いた物の頭が隠れた）
  private reveal(node: Element) {
    const who = node.classList.contains("msg") ? null : node.closest(".msg")?.querySelector(".who");
    const over = who ? who.getBoundingClientRect().height + Number.parseFloat(getComputedStyle(who).marginBottom) : 0;
    this.column.scrollTop += node.getBoundingClientRect().top - this.column.getBoundingClientRect().top - over;
  }
  // 着いた所を見せる: 列の上の端に合わせ、下へは送らない
  land(node: Element) {
    this.reveal(node);
    this.pinned = false;
    this.here();
  }
  // 一瞬だけ光らせる。続けて同じ通に着いたときも、光らせ直す
  flash(node: Element) {
    node.animate([{ background: "var(--indigo-50)" }, { background: "transparent" }], { duration: 1200, easing: "ease-out" });
  }
  private link(text: string, at: Element, cls: string) {
    const b = make("button", cls, text);
    this.targets.set(b, at);
    b.onclick = () => {
      this.reveal(at);
      this.pinned = false;
      this.lock = performance.now();
      for (const x of this.jumps.querySelectorAll(".here")) x.classList.remove("here");
      b.classList.add("here");
    };
    return b;
  }
  // 飛び先の一覧: 組ごとの行に札を足す。組の行は、使うときに作り、GROUPS の順に並べる。ans の札は組の先頭に置く。サブエージェントは、番号ごとに 1 つの札にまとめる
  private addJump(j: Jump) {
    let found = this.rows.get(j.group);
    if (found === undefined) {
      const row = make("div", "grp");
      const items = make("span", "gi");
      row.append(make("span", "gl", j.group), items);
      const after = GROUPS.slice(GROUPS.indexOf(j.group) + 1).find((g) => this.rows.has(g));
      this.jumps.insertBefore(row, after === undefined ? null : (this.rows.get(after)?.row ?? null));
      found = { row, items };
      this.rows.set(j.group, found);
    }
    const b = this.link(j.text, j.at, j.cls);
    if (j.agent !== undefined) {
      let e = this.agents.get(j.agent.num);
      if (e === undefined) {
        e = make("span", "ent");
        e.append(disc(j.agent), make("span", "", j.agent.name));
        found.items.append(e);
        this.agents.set(j.agent.num, e);
      }
      e.append(b);
    } else if (j.cls === "ans") found.items.prepend(b);
    else found.items.append(b);
  }
  // 会話の列と、飛び先の一覧を空にする
  clear() {
    this.column.textContent = "";
    this.jumps.textContent = "";
    this.rows.clear();
    this.agents.clear();
    this.lulls.length = 0;
    this.tools = null;
    this.hinted = null;
    this.lastMsg = undefined;
    this.answerAt = undefined;
  }
  // n の出来事 it を、列に足す。prev は、同じステップの 1 つ前に出た出来事。fresh は、いま出た物（出てくる動きを付ける）。to は、答えか出力を渡した先（渡していなければ空）
  put(n: Step, it: Item, prev: Item | undefined, fresh: boolean, to: string[]) {
    const d = render(n, it, { to, clock: this.clock, prev });
    const add = (node: HTMLElement) => {
      if (fresh) node.classList.add("new");
      this.hinted?.remove();
      this.hinted = null;
      this.column.append(node);
    };
    if (d.kind === "tool") {
      if (prev?.k !== "tool" || this.tools === null) {
        this.tools = make("div", "tools");
        add(this.tools);
      }
      this.tools.append(d.node);
    } else add(d.node);
    if (d.kind === "msg") this.lastMsg = d.node;
    if (it.k === "wait") this.lulls.push({ node: d.node, n, it });
    for (const j of d.jumps) {
      this.addJump(j);
      if (j.cls === "ans") this.answerAt = j.at;
    }
    return d.node;
  }
  // まだ何も出ていないステップの、列の真ん中の 1 行。次に出来事を足すと消える
  hint(node: HTMLElement) {
    this.hinted = node;
    this.column.append(node);
  }
  // 記録の無い間の字を、いまの時刻 T で書き直す: 返事を待っているサブエージェントの丸（居なければ、記録が無いだけ）と、長さ
  retime(T: number) {
    for (const w of this.lulls) {
      const { who, tail } = lull(w.n, w.it, T);
      w.node.textContent = `${waiting(who)} `;
      for (const a of who) w.node.append(disc(a), " ");
      w.node.append(tail);
    }
  }
  // 飛び先の一覧で、いま読んでいる所（列の上の端を越えた、一番下の飛び先）の札を、藍の地にする
  here() {
    if (performance.now() - this.lock < 400) return;
    const top = this.column.getBoundingClientRect().top + 60;
    let at: { b: Element; y: number } | undefined;
    for (const b of this.jumps.querySelectorAll("button")) {
      b.classList.remove("here");
      const y = this.targets.get(b)?.getBoundingClientRect().top;
      if (y !== undefined && y <= top && (at === undefined || y >= at.y)) at = { b, y };
    }
    at?.b.classList.add("here");
  }
  // 次か前の通。列の上の端から 24px までに頭がある通は、もう見えているので飛ばす。次の通は、列の一番下まで送ってあれば無い
  neighbour(dir: Dir) {
    const top = this.column.getBoundingClientRect().top;
    const all = [...this.column.querySelectorAll(".msg")];
    if (dir < 0) return all.findLast((x) => x.getBoundingClientRect().top < top - 24);
    if (this.column.scrollHeight - this.column.scrollTop - this.column.clientHeight < 4) return undefined;
    return all.find((x) => x.getBoundingClientRect().top > top + 24);
  }
}
