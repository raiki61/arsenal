// 実行の再生の、記録の出来事 1 件を、会話の列の部品（DOM）にする所。ブラウザの中で動く。page.ts が、この関数を字にして、その返す物を player（player.ts）に渡す形で埋める。
// 関数の外の物は、字にしたときに付いて来ないので、使わない（型だけは使ってよい。player.ts の頭と同じ訳）。
// 画面の状態（いまの時刻、選んだステップ、追従しているか）を持たず、受け取ったステップと出来事だけから作る。会話の列のどこに置くか、飛び先の一覧にどう並べるかは、player.ts が決める。
// 通は、左の欄の印で送り手を分ける（W はワークフロー、AI、番号の丸は sub-agent）。頭の行は「誰が・何をした」の 1 つの言い方にし、ステップの名前は出さない（右の列の見出しにある）。
// 答えの中の字の値は、欄の名前を見ずに値の形で見せ方を決める: 空白の無い 1 語で / か「.字」を含む値はパス（等幅の札）、字下げか // か /* で始まるか、; { } で終わる値はコード（等幅の塊）、ほかは Markdown の文。入れ子の値の見出しは、濃い字にする。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import type { Item, Piece, Step } from "./timeline";

export type Agent = { num: string; c: string; name: string };
// 飛び先の一覧の札 1 つ。group は組（Answer、Sent、Sub-agents、Calls）、at は飛び先。cls が ans の札は組の先頭に置き、その通がワークフローの使った答え（か出力）。agent は、サブエージェントの札の束ね先
export type Jump = { group: "Answer" | "Sent" | "Sub-agents" | "Calls"; text: string; at: Element; cls: "" | "ans" | "old" | "ref"; agent?: Agent };
// 出来事 1 件を作った物。kind は、通（msg）、道具の行（tool。続く道具の行は 1 つの表にまとめる）、記録の無い間（lull。字は時刻で変わるので、lull で書き直す）、ほか（other）
export type Drawn = { node: HTMLElement; kind: "msg" | "tool" | "lull" | "other"; jumps: Jump[] };
// 作るのに要る、ステップの外の事。to は、答えか出力を渡した先のステップ（渡していなければ空）。delivers は、渡したか（失敗したステップは渡さない）。prev は、同じステップの 1 つ前の出来事
export type Context = { to: string[]; delivers: boolean; clock: (ms: number) => string; prev?: Item };

export function message() {
  const make = (tag: string, cls = "", text?: string) => {
    const n = document.createElement(tag);
    if (cls !== "") n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c] ?? c);
  // 経過の長さ（秒か、分と秒）
  const span = (ms: number) => {
    const s = Math.round(ms / 1000);
    return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m${String(s % 60).padStart(2, "0")}s`;
  };
  // Markdown の小さな一部だけを形にする: 囲んだコード（差分の行に色）、表（揃えたまま）、箇条と番号の並び（印を自分の欄に置く。箇条の印は、- も * も、薄い • にする）、見出し、太字、`コード`。先に全部を無害な字にしてから、この形だけを戻す。ほかは書いたまま。
  const md = (text: string) => {
    const d = make("div", "md");
    d.innerHTML = text
      .split(/```[\w-]*\n?/)
      .map((part, i) => {
        if (i % 2 === 1)
          return `<pre>${part
            .replace(/\n$/, "")
            .split("\n")
            .map((l) => (/^\+(?!\+\+)/.test(l) ? `<span class="add">${esc(l)}</span>` : /^-(?!--)/.test(l) ? `<span class="del">${esc(l)}</span>` : esc(l)))
            .join("\n")}</pre>`;
        return esc(part)
          .replace(/((?:^\|.*\|[ \t]*\n?){2,})/gm, (t) => `<span class="tbl">${t.replace(/\n$/, "")}</span>\n`)
          .replace(
            /^( *)((?:[-*]|\d+\.) )(.*)$\n?/gm,
            (_, sp: string, mark: string, t: string) =>
              `<span class="li" style="margin-left:${sp.length * 0.55}em"><span class="mk">${/^[-*] $/.test(mark) ? "•" : mark}</span><span>${t}</span></span>`,
          )
          .replace(/\n*^(#{1,6}) +(.*)$\n*/gm, '<span class="h">$2</span>')
          .replace(/\n{2,}/g, '<span class="blank"></span>')
          .replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>")
          .replace(/`([^`\n]+)`/g, "<code>$1</code>");
      })
      .join("");
    return d;
  };
  // 形のある値（答えと、渡した値）。形を知らずに、全部の欄を出す。どの欄も目立たせない。
  const short = (x: unknown) => x === null || x === undefined || typeof x === "number" || typeof x === "boolean" || (typeof x === "string" && x.length <= 40 && !x.includes("\n"));
  // 並びの項目が、形のある値 1 つと、短い値だけなら、包みを開いて 1 つの項目にする（判定の lens と finding のように、包んだ物の横に札が付いた形）。
  // 短い値は、包んだ物の短い値と一緒に、#番号の行の札になる。欄の名前は見ない。同じ名前の欄があるときは、消さないように開かない
  const flat = (x: unknown) => {
    if (!isObj(x)) return x;
    const all = Object.entries(x);
    const inner = all.filter(([, y]) => isObj(y));
    const rest = all.filter(([, y]) => !isObj(y));
    const body = inner[0]?.[1];
    if (inner.length !== 1 || !isObj(body) || !rest.every(([, y]) => short(y)) || rest.some(([k]) => k in body)) return x;
    return { ...Object.fromEntries(rest), ...body };
  };
  // 字の値の形（頭のコメントの決まり）。
  const looks = (s: string) => (/^\S+$/.test(s) && /\/|\.\w/.test(s) && !s.endsWith(".") ? "path" : /^[ \t]|^\/[/*]|[;{}]\s*$/.test(s) ? "code" : "text");
  const str = (s: string) => (looks(s) === "text" ? md(s) : make("div", "code", s));
  const chip = (k: string, text: string, mono: boolean) => {
    const c = make("span", "chip2");
    c.append(make("b", "", k), mono ? make("span", "mono", text) : text);
    return c;
  };
  const value = (v: unknown): HTMLElement => {
    if (v === null || v === undefined || v === "") return make("span", "empty", "—");
    if (Array.isArray(v)) {
      if (v.length === 0) return make("span", "empty", "none");
      if (v.every((x) => typeof x !== "object" || x === null)) {
        const list = make("ul", "sl");
        for (const x of v) {
          const li = make("li");
          li.append(typeof x === "string" ? str(x) : md(String(x)));
          list.append(li);
        }
        return list;
      }
      const box = make("div", "cards");
      v.forEach((x, i) => {
        const c = make("div", "entry");
        c.append(make("div", "n", `#${i + 1}`), value(flat(x)));
        box.append(c);
      });
      return box;
    }
    if (!isObj(v)) return typeof v === "string" ? str(v) : md(String(v));
    const o = make("div", "obj");
    const chips = make("div", "chips");
    o.append(chips);
    for (const [k, x] of Object.entries(v)) {
      const shape = typeof x === "string" ? looks(x) : "text";
      if (short(x) && shape !== "code") {
        chips.append(chip(k, x === null || x === undefined || x === "" ? "—" : String(x), shape === "path"));
        continue;
      }
      const f = make("div", `f${typeof x === "object" ? " nest" : ""}`);
      f.append(make("div", `k${typeof x === "object" ? " sec" : ""}`, k + (Array.isArray(x) ? ` (${x.length})` : "")), value(x));
      o.append(f);
    }
    if (chips.children.length === 0) chips.remove();
    return o;
  };
  // 値が何を持つかを、形を知らずに 1 行で: 上の段の並びの名前と数。
  const count = (v: unknown) =>
    isObj(v)
      ? Object.entries(v)
          .filter(([, x]) => Array.isArray(x))
          .map(([k, x]) => `${k} ${(x as unknown[]).length}`)
          .join(" · ")
      : "";

  // ---- サブエージェント: 頼んだ順に番号を付け、頼みの id で引く ----
  const NUM = "123456789";
  // サブエージェントの色は、ほかの意味の色（藍はワークフロー、緑は答え、琥珀は入れた値、灰青は AI）を避ける
  const HUES = ["#0891b2", "#c026d3", "#be123c", "#0284c7", "#db2777"];
  // 番号の丸。色（--c）は、丸に置く
  const disc = (a: { num: string; c: string }) => {
    const d = make("span", "disc", a.num);
    d.style.setProperty("--c", a.c);
    return d;
  };
  const sub = (n: Step, id: string): Agent => {
    const asks = n.items.filter((it) => it.k === "ask");
    const i = asks.findIndex((it) => it.id === id);
    const it = asks[i];
    if (it === undefined) return { num: "?", c: "#94a3b8", name: "unknown sub-agent" };
    return { num: NUM[i] ?? `#${i + 1}`, c: HUES[i % HUES.length] ?? "#94a3b8", name: it.to + (it.type !== undefined && it.type !== "general-purpose" ? ` (${it.type})` : "") };
  };
  // 時刻 t に、頼んで返事の来ていないサブエージェントの番号
  const pending = (n: Step, t: number) => {
    const open: string[] = [];
    for (const it of n.items) {
      if (it.t > t) break;
      if (it.k === "ask") open.push(it.id);
      if (it.k === "reply" && open.includes(it.id)) open.splice(open.indexOf(it.id), 1);
    }
    return open.map((id) => sub(n, id).num).join("");
  };
  // 記録の無い間の字。who は、返事を待っているサブエージェントの番号
  const waiting = (who: string) => (who === "" ? "no log entries" : `waiting for ${who}`);
  // 一覧の行に出す、出来事の 1 行。行を変えない出来事は null
  const summary = (n: Step, it: Item): string | null => {
    if (it.k === "say") return "message";
    if (it.k === "system" || it.k === "prompt") return `received its ${it.k}`;
    if (it.k === "ask") return `→ sub-agent ${sub(n, it.id).num}`;
    if (it.k === "skill") return `→ skill ${it.name}`;
    if (it.k === "reply") return `← reply ${sub(n, it.id).num}`;
    if (it.k === "answer") return count(it.value) || "answer"; // 並びの数があれば数だけ
    if (it.k === "tool") return `${typeof it.who === "string" ? "" : `${sub(n, it.who.sub).num} `}tool ${it.name}`;
    if (it.k === "wait") return waiting(pending(n, it.t));
    if (it.k === "out") return "output";
    if (it.k === "error") return "failed";
    if (it.k === "skipped") return "skipped";
    return null;
  };
  // 記録の無い間の字。いまの時刻 T がその間の中なら、続いている長さを出す
  const lull = (n: Step, it: Extract<Item, { k: "wait" }>, T: number) => {
    const what = waiting(pending(n, it.t));
    const on = T < it.t + it.d;
    return { on, text: on ? `${what} … ${span(T - it.t)}` : `${what} for ${span(it.d)}` };
  };
  // 組み直した文: 定義に書いた字はそのまま、値の記号は、その名前の札の下に中身を出す。空の塊は作らない。値の直前の、見出しだけの字は、その値の塊へ移す。
  // ほかのステップから入れた形のある値（data）だけ、色を変える。refs は、その値の塊（飛び先に足す物）と、その記号。
  const parts = (list: Piece[]) => {
    const box = make("div", "parts");
    const refs: [string, Element][] = [];
    let lead = "";
    list.forEach((p, i) => {
      if (!("ref" in p)) {
        let text = p.text;
        const next = list[i + 1];
        const cut = next === undefined || !("ref" in next) ? null : text.match(/(?:^|\n)((?:#{1,6} .*\n?)\s*)$/);
        if (cut) {
          lead = cut[1] ?? "";
          text = text.slice(0, text.length - cut[0].length);
        }
        if (text.trim() === "") return;
        const d = make("div", "part");
        d.append(md(text.replace(/^\n+|\n+$/g, "")));
        box.append(d);
        return;
      }
      const d = make("div", `part${"value" in p ? " data" : ""}`);
      const h = make("div", "ph");
      const cut = p.truncated ? " — cut short in the run's records" : "";
      const note = "missing" in p ? (cut === "" ? " — no value in the run's records" : `${cut}, before this value`) : `${"value" in p && count(p.value) !== "" ? ` — ${count(p.value)}` : ""}${cut}`;
      h.append(make("span", "", p.ref), note);
      d.append(h);
      if (lead.trim() !== "") d.append(md(lead.trim()));
      lead = "";
      if ("value" in p) {
        refs.push([p.ref, d]);
        d.append(value(p.value));
      } else if ("text" in p) d.append(md(p.text));
      box.append(d);
    });
    return { box, refs };
  };
  // 道具の行の、呼んだ者を見分ける字。同じ者が続く行は、丸の代わりに縦の線にする
  const caller = (it: Item) => (it.k !== "tool" ? undefined : typeof it.who === "string" ? it.who : it.who.sub);

  // 出来事 1 件を作る。
  const render = (n: Step, it: Item, ctx: Context): Drawn => {
    const jumps: Jump[] = [];
    const jump = (group: Jump["group"], text: string, at: Element, cls: Jump["cls"] = "", agent?: Agent) => jumps.push({ group, text, at, cls, ...(agent === undefined ? {} : { agent }) });
    const txt = (cls: string, text: string) => make("span", cls, text);
    const other = (node: HTMLElement): Drawn => ({ node, kind: "other", jumps });
    // 通: 左の欄に送り手の印（W、AI、サブエージェントの番号の丸）、カードの頭の行に「誰が（送り手から決める）・役（role）・何をした（meta）」と、始まりからの時刻。
    // 何をした（meta）は 1 つの塊にする。会話の列が狭いときは、この塊を 2 行目へ送る。tip は、何をしたの塊の説明（title）
    const msg = (cls: string, by: "W" | "AI" | Agent, role: string, meta: (string | Element)[], body: Element, tip?: string) => {
      const m = make("div", `msg${cls === "" ? "" : ` ${cls}`}`);
      const av = typeof by === "string" ? make("div", `av ${by === "W" ? "wfav" : "aiav"}`, by) : make("div", "av sav", by.num);
      if (typeof by !== "string") m.style.setProperty("--c", by.c);
      const w = make("div", "who");
      const what = make("span", "meta");
      what.append(...meta);
      if (tip !== undefined) what.title = tip;
      w.append(txt("ttl", by === "W" ? "Workflow" : by === "AI" ? "AI" : by.name), ...(role === "" ? [] : [txt("role", role)]), what, txt("when", `+${ctx.clock(it.t)}`));
      const bd = make("div", "body");
      bd.append(body);
      const b = make("div", "bub");
      b.append(w, bd);
      m.append(av, b);
      return m;
    };
    const drawn = (node: HTMLElement): Drawn => ({ node, kind: "msg", jumps });
    const handed = ctx.to.length > 0 ? `→ handed to ${ctx.to.join(", ")}` : "";
    switch (it.k) {
      case "tool": {
        // 表の 1 行: 呼んだ者の印、道具、引数、時刻。引数がパスなら、フォルダを薄く、ファイル名を濃く
        const row = make("div");
        let who: HTMLElement;
        if (typeof it.who !== "string") {
          const s = sub(n, it.who.sub);
          who = disc(s);
          who.title = s.name;
        } else if (it.who === "unsure") {
          who = disc({ num: "?", c: "#94a3b8" });
          who.title = "A sub-agent was running. The log does not say whose call this is.";
        } else {
          who = make("span", "disc ai", "AI");
          who.title = n.id;
        }
        if (ctx.prev !== undefined && caller(ctx.prev) === caller(it)) who.classList.add("rep");
        const arg = make("span", "arg");
        const cut = /^[~/.][^\s]*\/[^\s/]+$/.test(it.line) ? it.line.lastIndexOf("/") + 1 : 0;
        if (cut > 0) arg.append(make("span", "dir", it.line.slice(0, cut)), make("span", "base", it.line.slice(cut)));
        else arg.append(it.line);
        row.append(who, make("span", "tn", it.name), arg, make("span", "at", `+${ctx.clock(it.t)}`));
        return { node: row, kind: "tool", jumps };
      }
      case "round":
        return other(make("div", "round", it.text));
      case "error":
        return other(make("div", "err", `node failed\n${it.text}`));
      case "skipped":
        return other(make("div", "notice", `skipped: ${it.text}`));
      case "warning":
        return other(make("div", "notice", `warning from the provider: ${it.text}`));
      case "fail":
        return other(make("div", "notice", `tool failed: ${it.text}`));
      case "system": {
        const m = msg("wf", "W", "", ["sent systemPrompt (rebuilt)"], parts(it.parts).box);
        jump("Sent", "systemPrompt", m);
        return drawn(m);
      }
      case "prompt": {
        // 値の塊の札は、prompt の札の後ろに並べる
        const { box, refs } = parts(it.parts);
        const m = msg("wf", "W", "", ["sent prompt (rebuilt)"], box);
        jump("Sent", "prompt", m);
        for (const [ref, d] of refs) jump("Sent", ref, d, "ref");
        return drawn(m);
      }
      case "say":
        return drawn(msg("", "AI", "", ["said"], md(it.text)));
      case "skill": {
        const m = msg("", "AI", "", [`calls skill ${it.name}`], md(it.text === "" ? "(no arguments)" : it.text));
        jump("Calls", "skill call", m);
        return drawn(m);
      }
      case "ask": {
        const s = sub(n, it.id);
        const m = msg("", "AI", "", ["asks ", disc(s), " ", txt("to", s.name)], md(it.text));
        jump("Sub-agents", "ask", m, "", s);
        return drawn(m);
      }
      case "reply": {
        const s = sub(n, it.id);
        const m = msg("", s, "", ["replied"], md(it.text));
        jump("Sub-agents", "reply", m, "", s);
        return drawn(m);
      }
      case "out": {
        // スクリプトのステップの出力。送り手は、ワークフロー（W）
        const m = msg(
          "answer",
          "W",
          "OUTPUT",
          [`${handed}${"truncated" in it && it.truncated ? " (cut short in the run's records)" : ""}`],
          // 空の出力は、空の塊にせず「—」。実行の要約に出力が無ければ、無いと書く
          "value" in it ? value(it.value) : "missing" in it ? make("span", "empty", "no output in the run's records") : it.text === "" ? value("") : md(`\`\`\`\n${it.text}\n\`\`\``),
        );
        jump("Answer", "output", m, "ans");
        return drawn(m);
      }
      case "wait":
        return { node: make("div", "lull"), kind: "lull", jumps };
      case "answer": {
        // 答えを 2 回出した AI では、ワークフローが使わなかった答えを灰にし、渡した先を書かない。頭の行は短く「1 of 2 · replaced」とし、正確な言い方は札の説明（title）に置く
        const all = n.items.filter((x) => x.k === "answer");
        const nth = all.indexOf(it) + 1;
        const old = all.length > 1 && it.used === false;
        const which = all.length > 1 ? `${nth} of ${all.length}${it.used === undefined ? "" : ` · ${it.used ? "used" : "replaced"}`}` : "";
        const to = old || !ctx.delivers ? "" : handed === "" ? "→ returned by the workflow" : handed;
        const text = [[which, count(it.value)].filter((x) => x !== "").join(" · "), to].filter((x) => x !== "").join(" ");
        const tip =
          all.length < 2
            ? undefined
            : it.used === undefined
              ? "The run's records do not say which answer the workflow used"
              : it.used
                ? "The answer the workflow used"
                : "Not the answer the workflow used: the AI answered again, and the workflow used another answer";
        const m = msg(`answer${old ? " replaced" : ""}`, "AI", "ANSWER", [text], value(it.value), tip);
        if (old) jump("Answer", `answer ${nth} (replaced)`, m, "old");
        else jump("Answer", "answer", m, "ans");
        return drawn(m);
      }
    }
  };
  return { make, span, disc, summary, lull, render };
}
export type Message = ReturnType<typeof message>;
