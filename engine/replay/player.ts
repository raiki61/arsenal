// 実行の再生のページの中のスクリプト。ブラウザの中で動く。page.ts が、この関数を字にして、HTML の script に埋める（HTML は 1 枚で完結させる）。
// ここに書く訳: 文字列の中に書くと、整形も、静的検査も、型の検査も当たらないため。関数の外の物（読み込んだ物、このファイルのほかの値）は、字にしたときに付いて来ないので、使わない（型だけは使ってよい。字にすると消える）。
// 左は流れの図で、上に載せるのは状態だけ（待ち・動いている・済みの枠、経過の札、出力が線を渡る札）。右は、選んだステップの出来事を時刻の順に、文を切らずに並べる。
// 右の通は、左の欄の印で送り手を分ける（W はワークフロー、AI、番号の丸は sub-agent）。頭の行は「誰が・何をした」の 1 つの言い方にし、ステップの名前は出さない（右の列の見出しにある）。
// 答えの中の字の値は、欄の名前を見ずに値の形で見せ方を決める: 空白の無い 1 語で / か「.字」を含む値はパス（等幅の札）、字下げか // か /* で始まるか、; { } で終わる値はコード（等幅の塊）、ほかは Markdown の文。入れ子の値の見出しは、濃い字にする。
// 再生は時刻に比例させず、出来事ごとに進める。記録の無い間は縮め、発言の所では字数に応じて止まる。箱の位置と線の道筋は、ページに埋めたデータ（流れの図を組む関数の返す値）から引く。図の SVG から読むのは、大きさ（viewBox）だけである。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import type { Placed, Point } from "../figure/figure";
import type { Item, Piece, Step, Timeline } from "./timeline";

export type Data = { timeline: Timeline; figure: Placed };

export function player(): void {
  // ---- 再生の速さ。1 か所にまとめる ----
  const PLAY = {
    maxGapMs: 2500, // 記録の無い間は、長くてもこれだけにして流す
    readBaseMs: 1200, // 発言の所で、これだけ止まり、
    readPerCharMs: 1.2, // 字数 1 つにつき、これだけ足す。上限は
    readMaxMs: 5000,
    flightMs: 1400, // 出力が線を渡る時間（1×）
    squeezedLabelMs: 20000, // これより長く縮めた間には、帯に札を付ける
    holdMs: 3500, // 追っているステップが再生の中で済んだら、答えを、これだけ（実時間）見せてから次へ移る
  };
  const need = <T extends Element>(selector: string): T => {
    const found = document.querySelector<T>(selector);
    if (found === null) throw new Error(`replay: ${selector} is missing`);
    return found;
  };
  const DATA = JSON.parse(need("#data").textContent ?? "") as Data;
  const TL = DATA.timeline;
  const NS = "http://www.w3.org/2000/svg";
  const make = (tag: string, cls = "", text?: string) => {
    const n = document.createElement(tag);
    if (cls !== "") n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const shape = (name: string, attrs: Record<string, string | number>, parent: Element) => {
    const n = document.createElementNS(NS, name);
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
  const span = (ms: number) => {
    const s = Math.round(ms / 1000);
    return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m${String(s % 60).padStart(2, "0")}s`;
  };
  const stage = need<HTMLElement>("#stage");
  const world = need<HTMLElement>("#world");
  const svg = need<SVGSVGElement>("#world svg");
  const over = need<SVGGElement>("#over");
  const thread = need<HTMLElement>("#thread");
  const jumps = need<HTMLElement>("#jump");
  const newer = need<HTMLElement>("#newer");
  const VB = svg.viewBox.baseVal;
  const [W, H] = [VB.width, VB.height];
  world.style.width = `${W}px`;
  world.style.height = `${H}px`;

  // ---- ステップの、画面の上の状態 ----
  type Mode = "wait" | "run" | "done" | "fail" | "skip";
  type View = Step & {
    fig?: { box: { x: number; y: number; w: number; h: number }; veil: Element; glow: Element; pill: Element; pillBox: Element; pillText: Element }; // 図の上の部品。図に箱の無いステップには無い
    tag?: HTMLElement; // 縮めたときに箱に重ねる名前の札
    row: HTMLElement;
    bar?: HTMLElement;
    seen: Item[];
    line: string;
    answered: boolean;
    mode: Mode;
    asks: Extract<Item, { k: "ask" }>[];
    doneAt?: number; // Follow が、このステップの済んだのを見た実時間。0 は、答えを見せて止まらない（読み手が済んだ後へ飛んだ）
  };
  const steps: View[] = TL.steps.map((s) => ({ ...s, row: make("div"), seen: [], line: "", answered: false, mode: "wait", asks: s.items.filter((it) => it.k === "ask") }));
  const byId = new Map(steps.map((s) => [s.id, s]));
  const receivers = (n: View) => steps.filter((m) => m.deps.includes(n.id));
  // 失敗したステップは、何も渡していない（渡した先を書かず、入力が届いた数に数えず、線の上も渡らない）
  const delivers = (n: View) => n.state !== "failed";
  const SPOKEN = new Set(["say", "reply", "ask", "skill", "answer", "out", "prompt", "system", "error"]);
  let moved = false;
  let hover: View | null = null; // 一覧の行か図の点の上にマウスがあるステップ。行と点の両方を光らせる

  // ---- 図: 箱の位置はデータから引き、状態の層を、図の上に重ねる ----
  for (const b of DATA.figure.boxes) {
    const n = byId.get(b.id);
    if (n === undefined) continue;
    const box = { x: b.x, y: b.y, width: b.w, height: b.h, rx: 14 };
    const veil = shape("rect", { ...box, class: "veil" }, over);
    const glow = shape("rect", { ...box, class: "glow" }, over);
    const pill = shape("g", { class: "pill" }, over);
    n.fig = { box: b, veil, glow, pill, pillBox: shape("rect", { height: 22, rx: 11 }, pill), pillText: shape("text", { y: 15.5, "text-anchor": "middle" }, pill) };
    const hit = shape("rect", { ...box, class: "hit" }, over);
    shape("title", {}, hit).textContent = n.id;
    hit.addEventListener("click", () => {
      if (!moved) pick(n);
    });
    hit.addEventListener("mouseenter", () => hovering(n));
    hit.addEventListener("mouseleave", () => hovering(null));
  }

  // ---- 文 ----
  const reveal = (node: Element) => {
    thread.scrollTop += node.getBoundingClientRect().top - thread.getBoundingClientRect().top;
  };
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c] ?? c);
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
    if (typeof x !== "object" || x === null || Array.isArray(x)) return x;
    const isObj = (y: unknown): y is Record<string, unknown> => typeof y === "object" && y !== null && !Array.isArray(y);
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
    if (typeof v !== "object") return typeof v === "string" ? str(v) : md(String(v));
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
    typeof v === "object" && v !== null && !Array.isArray(v)
      ? Object.entries(v)
          .filter(([, x]) => Array.isArray(x))
          .map(([k, x]) => `${k} ${(x as unknown[]).length}`)
          .join(" · ")
      : "";

  // ---- サブエージェント: 頼んだ順に番号を付け、頼みの id で引く ----
  const NUM = "123456789";
  // サブエージェントの色は、ほかの意味の色（藍はワークフロー、緑は答え、琥珀は入れた値、灰青は AI）を避ける
  const HUES = ["#0891b2", "#c026d3", "#be123c", "#0284c7", "#db2777"];
  type Agent = { num: string; c: string; name: string };
  // 番号の丸。色（--c）は、丸に置く
  const disc = (a: { num: string; c: string }) => {
    const d = make("span", "disc", a.num);
    d.style.setProperty("--c", a.c);
    return d;
  };
  const sub = (n: View, id: string): Agent => {
    const i = n.asks.findIndex((it) => it.id === id);
    const it = n.asks[i];
    if (it === undefined) return { num: "?", c: "#94a3b8", name: "unknown sub-agent" };
    return { num: NUM[i] ?? `#${i + 1}`, c: HUES[i % HUES.length] ?? "#94a3b8", name: it.to + (it.type !== undefined && it.type !== "general-purpose" ? ` (${it.type})` : "") };
  };
  // 時刻 t に、頼んで返事の来ていないサブエージェント
  const pending = (n: View, t: number) => {
    const open: string[] = [];
    for (const it of n.items) {
      if (it.t > t) break;
      if (it.k === "ask") open.push(it.id);
      if (it.k === "reply" && open.includes(it.id)) open.splice(open.indexOf(it.id), 1);
    }
    return open.map((id) => sub(n, id).num);
  };
  // 記録の無い間の字。who は、返事を待っているサブエージェントの番号
  const waiting = (who: string) => (who === "" ? "no log entries" : `waiting for ${who}`);
  const oneLine = (n: View, it: Item): string | null => {
    if (it.k === "say") return "message";
    if (it.k === "system" || it.k === "prompt") return `received its ${it.k}`;
    if (it.k === "ask") return `→ sub-agent ${sub(n, it.id).num}`;
    if (it.k === "skill") return `→ skill ${it.name}`;
    if (it.k === "reply") return `← reply ${sub(n, it.id).num}`;
    if (it.k === "answer") return `answer${count(it.value) === "" ? "" : `: ${count(it.value)}`}`;
    if (it.k === "tool") return `${typeof it.who === "string" ? "" : `${sub(n, it.who.sub).num} `}tool ${it.name}`;
    if (it.k === "wait") return waiting(pending(n, it.t).join(""));
    if (it.k === "out") return "output";
    if (it.k === "error") return "failed";
    if (it.k === "skipped") return "skipped";
    return null;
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
  // 飛び先の一覧の札と、その飛び先。いま読んでいる所の札を探すのに使う
  const targets = new WeakMap<Element, Element>();
  const GROUPS = ["Answer", "Sent", "Sub-agents", "Calls"] as const;
  const lulls: { node: HTMLElement; it: Extract<Item, { k: "wait" }>; who: string }[] = [];
  let pinned = true; // 読み手が一番下に居るか。居れば、新しい通が来たら下へ送る
  const bubble = (n: View, it: Item, fresh: boolean): Element | undefined => {
    const add = <T extends Element>(node: T) => {
      if (fresh) node.classList.add("new");
      if (thread.firstElementChild?.classList.contains("hint")) thread.firstElementChild.remove(); // show が、空の列にだけ出す
      thread.append(node);
      return node;
    };
    // 飛び先の一覧: 組（Answer、Sent、Sub-agents、Calls）ごとの行に札を足す。組の行は、使うときに作り、GROUPS の順に並べる
    const group = (name: (typeof GROUPS)[number]) => {
      const rows = [...jumps.querySelectorAll<HTMLElement>(".grp")];
      const found = rows.find((g) => g.dataset.g === name)?.lastElementChild;
      if (found instanceof HTMLElement) return found;
      const g = make("div", "grp");
      const items = make("span", "gi");
      g.dataset.g = name;
      g.append(make("span", "gl", name), items);
      jumps.insertBefore(g, rows.find((r) => GROUPS.indexOf(r.dataset.g as (typeof GROUPS)[number]) > GROUPS.indexOf(name)) ?? null);
      return items;
    };
    const link = (text: string, node: Element, cls = "") => {
      const b = make("button", cls, text);
      targets.set(b, node);
      b.onclick = () => {
        reveal(node);
        pinned = false;
      };
      return b;
    };
    const jump = (name: (typeof GROUPS)[number], text: string, node: Element, cls = "") => group(name).append(link(text, node, cls));
    // サブエージェントは 1 つの札にまとめる: 番号の丸、名前、頼み（ask）と返事（reply）への飛び先
    const agentJump = (s: Agent, what: string, node: Element) => {
      const items = group("Sub-agents");
      let e = [...items.children].find((x) => x instanceof HTMLElement && x.dataset.num === s.num);
      if (e === undefined) {
        const made = make("span", "ent");
        made.dataset.num = s.num;
        made.append(disc(s), make("span", "", s.name));
        items.append(made);
        e = made;
      }
      e.append(link(what, node));
    };
    const txt = (cls: string, text: string) => make("span", cls, text);
    // 通: 左の欄に送り手の印（W、AI、サブエージェントの番号の丸）、カードの頭の行に「誰が（title）・役（role）・何をした（meta）」と、始まりからの時刻。
    // 何をした（meta）は 1 つの塊にする。会話の列が狭いときは、この塊を 2 行目へ送る
    const msg = (cls: string, by: "W" | "AI" | Agent, title: string, role: string, meta: (string | Element)[], body: Element) => {
      const m = make("div", `msg${cls === "" ? "" : ` ${cls}`}`);
      const av = typeof by === "string" ? make("div", `av ${by === "W" ? "wfav" : "aiav"}`, by) : make("div", "av sav", by.num);
      if (typeof by !== "string") m.style.setProperty("--c", by.c);
      const w = make("div", "who");
      const what = make("span", "meta");
      what.append(...meta);
      w.append(txt("ttl", title), ...(role === "" ? [] : [txt("role", role)]), what, txt("when", `+${clock(it.t)}`));
      const bd = make("div", "body");
      bd.append(body);
      const b = make("div", "bub");
      b.append(w, bd);
      m.append(av, b);
      return add(m);
    };
    const handed = () => {
      const to = delivers(n) ? receivers(n).map((m) => m.id) : [];
      return to.length > 0 ? `→ handed to ${to.join(", ")}` : "";
    };
    switch (it.k) {
      case "tool": {
        const last = thread.lastElementChild;
        const g = last instanceof HTMLElement && last.classList.contains("tools") ? last : add(make("div", "tools"));
        // 表の 1 行: 呼んだ者の印、道具、引数、時刻。引数がパスなら、フォルダを薄く、ファイル名を濃く
        const row = make("div");
        // key は、呼んだ者を見分ける字。同じ者が続く行は、丸の代わりに縦の線にする
        let who: HTMLElement;
        let key: string;
        if (typeof it.who !== "string") {
          const s = sub(n, it.who.sub);
          who = disc(s);
          who.title = s.name;
          key = it.who.sub;
        } else if (it.who === "unsure") {
          who = disc({ num: "?", c: "#94a3b8" });
          who.title = "A sub-agent was running. The log does not say whose call this is.";
          key = "?";
        } else {
          who = make("span", "disc ai", "AI");
          who.title = n.id;
          key = "AI";
        }
        if (g.dataset.last === key) who.classList.add("rep");
        g.dataset.last = key;
        const arg = make("span", "arg");
        const cut = /^[~/.][^\s]*\/[^\s/]+$/.test(it.line) ? it.line.lastIndexOf("/") + 1 : 0;
        if (cut > 0) arg.append(make("span", "dir", it.line.slice(0, cut)), make("span", "base", it.line.slice(cut)));
        else arg.append(it.line);
        row.append(who, make("span", "tn", it.name), arg, make("span", "at", `+${clock(it.t)}`));
        g.append(row);
        return undefined;
      }
      case "round":
        return add(make("div", "round", it.text));
      case "error":
        return add(make("div", "err", `node failed\n${it.text}`));
      case "skipped":
        return add(make("div", "notice", `skipped: ${it.text}`));
      case "warning":
        return add(make("div", "notice", `warning from the provider: ${it.text}`));
      case "fail":
        return add(make("div", "notice", `tool failed: ${it.text}`));
      case "system": {
        const m = msg("wf", "W", "Workflow", "", ["sent systemPrompt (rebuilt)"], parts(it.parts).box);
        jump("Sent", "systemPrompt", m);
        return m;
      }
      case "prompt": {
        // 値の塊の札は、prompt の札の後ろに並べる
        const { box, refs } = parts(it.parts);
        const m = msg("wf", "W", "Workflow", "", ["sent prompt (rebuilt)"], box);
        jump("Sent", "prompt", m);
        for (const [ref, d] of refs) jump("Sent", ref, d, "ref");
        return m;
      }
      case "say":
        return msg("", "AI", "AI", "", ["said"], md(it.text));
      case "skill": {
        const m = msg("call", "AI", "AI", "", [`calls skill ${it.name}`], md(it.text === "" ? "(no arguments)" : it.text));
        jump("Calls", "skill call", m);
        return m;
      }
      case "ask": {
        const s = sub(n, it.id);
        const m = msg("call", "AI", "AI", "", ["asks ", disc(s), " ", txt("to", s.name)], md(it.text));
        agentJump(s, "ask", m);
        return m;
      }
      case "reply": {
        const s = sub(n, it.id);
        const m = msg("", s, s.name, "", ["replied"], md(it.text));
        agentJump(s, "reply", m);
        return m;
      }
      case "out": {
        // スクリプトのステップの出力。送り手は、ワークフロー（W）
        const m = msg(
          "answer",
          "W",
          "Workflow",
          "OUTPUT",
          [`${handed()}${"truncated" in it && it.truncated ? " (cut short in the run's records)" : ""}`],
          // 空の出力は、空の塊にせず「—」。実行の要約に出力が無ければ、無いと書く
          "value" in it ? value(it.value) : "missing" in it ? make("span", "empty", "no output in the run's records") : it.text === "" ? value("") : md(`\`\`\`\n${it.text}\n\`\`\``),
        );
        group("Answer").prepend(link("output", m, "ans"));
        return m;
      }
      case "wait": {
        const w = add(make("div", "lull"));
        lulls.push({ node: w, it, who: pending(n, it.t).join("") });
        return w;
      }
      case "answer": {
        // 答えを 2 回出した AI では、ワークフローが使わなかった答えを灰にし、渡した先を書かない。頭の行は短く「1 of 2 · replaced」とし、正確な言い方は札の説明（title）に置く
        const all = n.items.filter((x) => x.k === "answer");
        const nth = all.indexOf(it) + 1;
        const old = all.length > 1 && it.used === false;
        const which = all.length > 1 ? `${nth} of ${all.length}${it.used === undefined ? "" : ` · ${it.used ? "used" : "replaced"}`}` : "";
        const given = handed();
        const to = old || !delivers(n) ? "" : given === "" ? "→ returned by the workflow" : given;
        const text = [[which, count(it.value)].filter((x) => x !== "").join(" · "), to].filter((x) => x !== "").join(" ");
        const m = msg(`answer${old ? " replaced" : ""}`, "AI", "AI", "ANSWER", [text], value(it.value));
        if (all.length > 1) {
          const head = m.querySelector<HTMLElement>(".who .meta");
          if (head !== null)
            head.title =
              it.used === undefined
                ? "The run's records do not say which answer the workflow used"
                : it.used
                  ? "The answer the workflow used"
                  : "Not the answer the workflow used: the AI answered again, and the workflow used another answer";
        }
        if (old) group("Answer").append(link(`answer ${nth} (replaced)`, m, "old"));
        else group("Answer").prepend(link("answer", m, "ans"));
        return m;
      }
    }
  };

  // ---- 時刻: 時計ではなく出来事ごとに進める。記録の無い間は縮め、発言には読む時間を取る ----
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

  let T = 0;
  let V = 0;
  let applied = 0;
  let playing = false;
  let speed = 2;
  let last = 0;
  let shown: View | null = null;
  let follow = true;
  let paused = false; // Follow のまま、読み手が上へ戻して読んでいる間。ステップを移らない
  let flights: { c: HTMLElement; points: Point[]; len: number; p: number }[] = [];
  // 列を、スクリプトが動かした所。読み手のスクロールと分けるのに使う（読み手が上へ戻したときだけ、Follow を止める）
  let mine = -1;
  const toBottom = () => {
    thread.scrollTop = thread.scrollHeight;
    mine = thread.scrollTop;
    pinned = true;
  };
  const finished = (n: View | null) => n !== null && (n.mode === "done" || n.mode === "fail" || n.mode === "skip");
  const roster = need<HTMLElement>("#roster");
  const hovering = (n: View | null) => {
    hover = n;
    paint();
  };
  for (const n of steps) {
    n.row.className = "row wait";
    // 一覧の行は、キーボードでも選べる（Tab で移り、Enter で選ぶ）
    n.row.tabIndex = 0;
    n.row.setAttribute("role", "button");
    n.row.addEventListener("keydown", (e) => {
      if (e.key === "Enter") pick(n);
    });
    // 名前は切らずに折り返す。全部の名前は、説明（title）にも置く
    const name = make("span", "nm", n.id);
    name.title = n.id;
    n.row.append(make("span", "dot"), name, make("span", "last"), make("span", "st"));
    roster.append(n.row);
    // マウスで選んだら、キーの入力（Space、矢印）を会話の列へ移す。キーボードで選んだとき（Enter）は、行に残す
    n.row.onclick = (e) => {
      pick(n);
      if (e.detail > 0) thread.focus({ preventScroll: true });
    };
    n.row.onmouseenter = () => hovering(n);
    n.row.onmouseleave = () => hovering(null);
  }
  const apply = ({ n, it }: { n: View; it: Item }, fresh: boolean) => {
    n.seen.push(it);
    n.line = oneLine(n, it) ?? n.line;
    if ((it.k === "answer" || it.k === "out") && delivers(n)) {
      n.answered = true;
      if (fresh && playing) fly(n);
    }
    if (shown === n) {
      // 一番下に居る読み手だけを、新しい通へ送る。上へ戻して読んでいる人は動かさず、「↓ Newest」を出す（読んでいる所から引きはがすと、読めなかった）
      // Follow で見ている AI が答えたら、答えの頭に合わせる（済んだ後、答えを PLAY.holdMs だけ見せる）
      const was = pinned;
      const m = bubble(n, it, fresh);
      if (was && follow && fresh && it.k === "answer" && m !== undefined) {
        reveal(m);
        mine = thread.scrollTop;
        flash(m);
      } else if (was) toBottom();
      else if (fresh) newer.hidden = false;
    }
  };
  // 出力が、図の線の上を、受け取るステップへ渡る。線の折れ目は、データから引く。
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
      const edge = DATA.figure.edges.find((e) => e.from === n.id && e.to === to.id);
      if (edge === undefined) continue;
      const c = make("div", "chip", "output");
      world.append(c);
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
      f.c.style.left = `${pt.x - VB.x}px`;
      f.c.style.top = `${pt.y - VB.y}px`;
      f.c.style.fontSize = `${12 / k}px`;
      return true;
    });
  };
  // 状態の字。一覧の行と右の列の見出しは stateText、図の箱の札と縮めた図の名前の札は badge（待っている間は、届いた入力の数）
  const elapsed = (n: View) => clock(T - (n.from ?? 0));
  const mark = (n: View) => (n.mode === "fail" ? "✕" : "✓");
  const stateText = (n: View) => (n.mode === "wait" ? "waiting" : n.mode === "skip" ? "skipped" : n.mode === "run" ? `● ${elapsed(n)}` : `${mark(n)} ${span((n.to ?? 0) - (n.from ?? 0))}`);
  const badge = (n: View) => (n.mode === "wait" ? `${n.deps.filter((d) => byId.get(d)?.answered).length}/${n.deps.length}` : n.mode === "run" ? elapsed(n) : n.mode === "skip" ? "skip" : mark(n));
  // 会話の列と、飛び先の一覧を空にする
  const clear = () => {
    thread.textContent = "";
    jumps.textContent = "";
    lulls.length = 0;
  };
  const show = (n: View) => {
    shown = n;
    clear();
    need("#tName").textContent = n.id;
    for (const it of n.seen) bubble(n, it, false);
    if (n.seen.length === 0) thread.append(make("div", "hint", "Nothing from this step yet."));
    toBottom();
    newer.hidden = true;
    for (const m of steps) m.bar?.classList.toggle("sel", m === n);
  };
  // 一瞬だけ光らせる。続けて同じ通に着いたときも、光らせ直す
  function flash(m: Element) {
    m.classList.remove("flash");
    void (m as HTMLElement).offsetWidth;
    m.classList.add("flash");
  }
  newer.onclick = () => {
    toBottom();
    paused = false;
    newer.hidden = true;
    paint();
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
  // 読み手が上へ戻したら、Follow を止め（paused）、一番下まで戻したら続ける。スクリプトが動かした分（mine）では止めない
  thread.addEventListener("scroll", () => {
    pinned = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 48;
    if (Math.abs(thread.scrollTop - mine) >= 2) paused = follow && !pinned;
    if (pinned) newer.hidden = true;
    here();
    label();
    followLabel();
  });
  // 会話の列は、押すとキーの入力を受ける（Space と矢印を、ほかの所に取られない）
  thread.tabIndex = -1;
  thread.addEventListener("mousedown", () => thread.focus({ preventScroll: true }));
  // 着いた所を見せる: 列の上の端に合わせ、下へは送らない
  const land = (node: Element) => {
    reveal(node);
    pinned = false;
    here();
  };
  // Follow のボタン: 追っている（on）、読み手が上へ戻して止めている（paused、琥珀の点）、追っていない（off）、実行が済んだ（押せない）
  const followButton = need<HTMLButtonElement>("#follow");
  const FOLLOW = {
    on: ["Following the run", "On: shows the running step and keeps its newest message in view. Click to stop; picking a step also stops it."],
    paused: ["Resume following", "Paused because you scrolled up. Click to go back to the running step and its newest message."],
    off: ["Follow the run", "Off. Click to show the running step and keep its newest message in view."],
    over: ["Run finished", "The run has finished, so there is nothing to follow. Use Restart or the timeline to watch it again."],
  } as const;
  function followLabel() {
    const st = T >= TL.total ? "over" : !follow ? "off" : paused ? "paused" : "on";
    followButton.disabled = st === "over";
    followButton.className = `b${st === "on" || st === "paused" ? ` ${st}` : ""}`;
    [followButton.textContent, followButton.title] = FOLLOW[st];
  }
  // 読み手が Follow を入れたときは、見ているステップが済んでいても、答えを見せて止まらずに移る
  const setFollow = (on: boolean) => {
    follow = on;
    paused = false;
    if (on && finished(shown) && shown !== null) shown.doneAt = 0;
    followLabel();
  };
  // ステップを選ぶ。済んだステップなら、ワークフローが使った答え（スクリプトなら出力）の頭に着く
  const pick = (n: View) => {
    setFollow(false);
    show(n);
    paint();
    const answer = [...thread.querySelectorAll(".msg.answer:not(.replaced)")].at(-1);
    if (answer !== undefined && n.mode !== "run") land(answer);
    label();
  };
  // paint が毎回書く所
  const out = {
    state: need("#tState"),
    live: need("#live"),
    cost: need("#cost"),
    clock: need("#clock"),
    headline: need<HTMLElement>("#headline"),
    past: need<HTMLElement>("#past"),
  };
  const paint = () => {
    let live = 0;
    for (const n of steps) {
      n.mode =
        n.state === "skipped" ? (T >= (n.from ?? 0) ? "skip" : "wait") : n.from === undefined || T < n.from ? "wait" : n.to === undefined || T < n.to ? "run" : n.state === "failed" ? "fail" : "done";
      if (n.mode === "run") live++;
    }
    // Follow で見ているステップが再生の中で済んだら、答えを PLAY.holdMs だけ見せてから移る
    if (follow && shown !== null && finished(shown) && shown.doneAt === undefined) shown.doneAt = playing ? performance.now() : 0;
    const holding = shown?.doneAt !== undefined && shown.doneAt > 0 && performance.now() - shown.doneAt < PLAY.holdMs;
    if (follow && !paused && !holding) {
      const run = steps.filter((n) => n.mode === "run");
      const ended = steps.filter((n) => n.mode === "done" || n.mode === "fail");
      const want = shown?.mode === "run" ? shown : (run.find((n) => n.kind === "agent") ?? run[0] ?? (shown !== null && shown.mode !== "wait" ? shown : ended.at(-1)) ?? steps[0]);
      if (want !== undefined && want !== shown) show(want);
    }
    for (const n of steps) {
      n.row.className = `row ${n.mode} ${n.kind}${n === shown ? " sel" : ""}${n === hover ? " hov" : ""}`;
      const [, , lastLine, state] = n.row.children;
      // 一覧の行の、最後の出来事。「名前 数」の組の中では折り返さず、「 · 」でだけ折り返す
      if (lastLine !== undefined)
        lastLine.textContent =
          n.mode === "wait"
            ? ""
            : n.line
                .replace(/^answer: /, "")
                .split(" · ")
                .map((x) => x.replace(/ /g, "\u00a0"))
                .join(" · ");
      if (state !== undefined) state.textContent = n.mode === "wait" ? "" : stateText(n);
      if (n.fig === undefined) continue;
      const { veil, glow, pill, pillText } = n.fig;
      veil.classList.toggle("off", n.mode !== "wait" && n.mode !== "skip");
      glow.setAttribute("class", `glow ${n.mode === "wait" ? "" : n.mode}${n === shown ? " sel" : ""}${n === hover ? " hot" : ""}`);
      pill.setAttribute("class", `pill ${n.mode}${n.mode === "wait" && n.deps.some((d) => byId.get(d)?.answered) ? " got" : ""}`);
      pillText.textContent = badge(n);
    }
    place();
    for (const w of lulls) {
      const on = T < w.it.t + w.it.d;
      const what = waiting(w.who);
      w.node.classList.toggle("live", on);
      w.node.textContent = on ? `${what} … ${span(T - w.it.t)}` : `${what} for ${span(w.it.d)}`;
    }
    // 見ているステップに、まだ出ていない通があれば、いつまでを出しているかを書く
    out.state.textContent = shown === null ? "" : `${stateText(shown)}${shown.seen.length < shown.items.length ? `  ·  showing up to +${clock(T)}` : ""}`;
    out.live.textContent = String(live);
    out.cost.textContent = TL.cost !== undefined && T >= TL.total ? `$${TL.cost.toFixed(2)}` : "—";
    out.clock.textContent = `${clock(T)} / ${clock(TL.total)}`;
    const p = `${(V / VT) * 100}%`;
    out.headline.style.left = p;
    out.past.style.width = p;
    followLabel();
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
        n.answered = false;
        n.doneAt = undefined;
      }
      for (const f of flights) f.c.remove();
      flights = [];
      shown = null;
      clear();
    }
    if (how === "step" || how === "jump") for (const n of steps) n.doneAt = n.to !== undefined && n.to <= t ? 0 : undefined;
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
  const playButton = need<HTMLElement>("#play");
  // 見ているステップの、次か前の通。済んだステップでは、時刻を変えず、会話の中の位置で探す。
  // 列の上の端から 24px までに頭がある通は、もう見えているので飛ばす
  const neighbour = (dir: number) => {
    const top = thread.getBoundingClientRect().top;
    const all = [...thread.querySelectorAll(".msg")];
    if (dir < 0) return all.findLast((m) => m.getBoundingClientRect().top < top - 24);
    if (thread.scrollHeight - thread.scrollTop - thread.clientHeight < 4) return undefined;
    return all.find((m) => m.getBoundingClientRect().top > top + 24);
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
  const tick = (now: number) => {
    const dt = Math.min(100, now - last);
    if (playing) {
      seek(V + dt * speed, "play");
      moveFlights(dt);
      if (V >= VT) setPlaying(false);
    }
    last = now;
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
      const m = neighbour(dir);
      if (m !== undefined) {
        land(m);
        flash(m);
      }
      label();
      return;
    }
    const t = spokenAt(dir);
    if (t === undefined) return;
    setPlaying(false);
    seek(toV(t) + 0.001, "step");
    const m = [...thread.querySelectorAll(".msg")].at(-1);
    if (m === undefined) return;
    land(m);
    flash(m);
  };
  need<HTMLElement>("#next").onclick = () => step(1);
  need<HTMLElement>("#prev").onclick = () => step(-1);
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
  // 下の帯: ステップごとの棒と、縮めた間の札。押すか引くと、その時刻へ動く
  const lanes = need<HTMLElement>("#lanes");
  steps.forEach((n, i) => {
    if (n.from === undefined) return;
    const [a, b] = [toV(n.from), toV(n.to ?? TL.total)];
    n.bar = make("div", "bar");
    n.bar.title = n.id;
    n.bar.style.cssText = `left:${(a / VT) * 100}%;width:max(3px,${((b - a) / VT) * 100}%);top:${5 + i * (38 / steps.length)}px`;
    lanes.append(n.bar);
  });
  // 縮めた間の札。帯に収まらないか、前の札に重なるなら、短い字（… squeezed）にし、それでも重なるなら、字を出さずに線だけ引く。全部の字は、説明（title）に置く
  const squeezed: { g: HTMLElement; long: string; short: string }[] = [];
  for (let i = 1; i < marks.length; i++) {
    const gap = (marks[i] ?? 0) - (marks[i - 1] ?? 0);
    if (gap <= PLAY.squeezedLabelMs) continue;
    const at = ((vAt[i - 1] ?? 0) + ((vAt[i] ?? 0) - (vAt[i - 1] ?? 0)) / 2) / VT;
    const g = make("div", "gap");
    g.title = `${span(gap)} of silence squeezed`;
    squeezed.push({ g, long: g.title, short: `${span(gap)} squeezed` });
    if (at > 0.7) {
      g.style.right = `${(1 - at) * 100}%`;
      g.classList.add("left");
    } else g.style.left = `${at * 100}%`;
    lanes.append(g);
  }
  const fitSqueezed = () => {
    const box = lanes.getBoundingClientRect();
    let before: DOMRect | undefined; // 字を出した前の札
    for (const { g, long, short } of squeezed) {
      const fits = () => {
        const r = g.getBoundingClientRect();
        return r.left >= box.left && r.right <= box.right && (before === undefined || r.left >= before.right + 4 || r.right <= before.left - 4);
      };
      g.textContent = long;
      if (!fits()) g.textContent = short;
      if (!fits()) g.textContent = "";
      if (g.textContent !== "") before = g.getBoundingClientRect();
    }
  };
  new ResizeObserver(fitSqueezed).observe(lanes);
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

  // ---- 図を動かす: つかむかホイールで動かし、Ctrl か ⌘ とホイールで拡大と縮小 ----
  const PILL = { run: 50, other: 30, maxScreenPx: 0.8, maxOfCard: 0.45 };
  // 縮めて図の字が読めないとき（倍率が scale より小さい）は、箱に名前の札を重ねる。箱の幅が fillPx 以上なら札で箱を覆い、狭ければ箱の真ん中に置く
  const FAR = { scale: 0.6, fillPx: 56 };
  const DOT = 6; // 点だけの図の、点の半径（CSS の #stage.dots .ntag の大きさの半分）
  // 一覧の上下の余白と、図の下の線。図に使える高さを、左の列の高さから引いて出す
  const ROSTER_EDGE = 14;
  let k = 1;
  let ox = 0;
  let oy = 0;
  let grab: { x: number; y: number; sx: number; sy: number } | null = null;
  let touched = false;
  function place() {
    world.style.transform = `translate(${ox}px,${oy}px) scale(${k})`;
    stage.classList.toggle("far", k < FAR.scale);
    const dots = stage.classList.contains("dots");
    for (const n of steps) {
      if (n.fig === undefined) continue;
      const { box, pill, pillBox, pillText } = n.fig;
      if (n.tag === undefined) {
        n.tag = make("div", "ntag");
        n.tag.title = n.id;
        n.tag.append(make("b", "", n.id), make("small"));
        n.tag.onclick = () => {
          if (!moved) pick(n);
        };
        n.tag.onmouseenter = () => hovering(n);
        n.tag.onmouseleave = () => hovering(null);
        stage.append(n.tag);
      }
      // 札の中には、済んでいなければ、図の札と同じ字（経過の時間か、届いた入力の数）を出す
      const [x, y, w, h] = [ox + (box.x - VB.x) * k, oy + (box.y - VB.y) * k, box.w * k, box.h * k];
      const fill = w >= FAR.fillPx && !dots;
      n.tag.className = `ntag ${n.mode}${fill ? " fill" : ""}${n === shown ? " sel" : ""}${n === hover ? " hot" : ""}`;
      if (n.tag.lastChild !== null) n.tag.lastChild.textContent = n.mode === "done" ? "" : badge(n);
      n.tag.style.cssText = fill ? `left:${x}px;top:${y}px;width:${w}px;height:${h}px` : `left:${x + w / 2}px;top:${y + h / 2}px`;
      if (!dots || n !== shown) n.tag.firstElementChild?.removeAttribute("style");
      // 箱の札（経過の時間か、届いた入力の数）は、箱の右上に、縮めても読める大きさで置く
      const pw = n.mode === "run" ? PILL.run : PILL.other;
      const s = Math.max(1, Math.min(PILL.maxScreenPx / k, (box.w * PILL.maxOfCard) / PILL.run));
      pillBox.setAttribute("width", String(pw));
      pillText.setAttribute("x", String(pw / 2));
      pill.setAttribute("transform", `translate(${box.x + box.w - pw * s - 4},${box.y - 11 * s}) scale(${s})`);
    }
    if (dots) nameDot();
  }
  // 点だけの図で、選んだステップの点に名前を添える。上、右、左、下の順に、ほかの点を覆わない最初の所に置き、図の枠の内へ押し戻す
  function nameDot() {
    const name = shown?.tag?.firstElementChild;
    if (shown?.fig === undefined || !(name instanceof HTMLElement)) return;
    const at = (b: { x: number; y: number; w: number; h: number }) => ({ x: ox + (b.x - VB.x + b.w / 2) * k, y: oy + (b.y - VB.y + b.h / 2) * k });
    const c = at(shown.fig.box);
    const [w, h] = [name.offsetWidth, name.offsetHeight];
    const others = steps.flatMap((n) => (n === shown || n.fig === undefined ? [] : [at(n.fig.box)]));
    const covers = (x: number, y: number) => others.some((o) => x < o.x + DOT + 2 && o.x - DOT < x + w + 2 && y < o.y + DOT + 2 && o.y - DOT < y + h + 2);
    const inside = ([x, y]: number[]) => [Math.min(Math.max(x ?? 0, 2), stage.clientWidth - w - 2), Math.min(Math.max(y ?? 0, 1), stage.clientHeight - h - 1)];
    const ways = [
      [c.x - w / 2, c.y - DOT - 3 - h],
      [c.x + DOT + 4, c.y - h / 2],
      [c.x - DOT - 4 - w, c.y - h / 2],
      [c.x - w / 2, c.y + DOT + 3],
    ].map(inside);
    const [x, y] = ways.find(([x, y]) => !covers(x ?? 0, y ?? 0)) ?? ways[0] ?? [0, 0];
    // 名前は点の中に置いた要素なので、点の左上（中心から DOT 戻した所）からの位置にする
    name.style.cssText = `left:${(x ?? 0) - (c.x - DOT)}px;top:${(y ?? 0) - (c.y - DOT)}px`;
  }
  // 図を左の列の幅に合わせ、上に寄せる。図の高さは、組んだ図の大きさまでにし、残りを一覧に回す。
  // 名前の札が重なるか、列からはみ出すほど狭いときは、図をしまわずに、点だけの図（dots）にする。名前は、選んだステップの点にだけ添える
  const left = need<HTMLElement>("#left");
  const fit = () => {
    const avail = left.clientHeight - [...roster.children].reduce((h, e) => h + (e as HTMLElement).offsetHeight, ROSTER_EDGE);
    const w = left.clientWidth;
    if (w < 50 || avail < 50) return;
    k = Math.max(0.1, Math.min((w - 24) / W, (avail - 24) / H, 1.4));
    stage.style.height = `${Math.min(avail, H * k + 24)}px`;
    ox = (w - W * k) / 2;
    oy = 12;
    stage.classList.remove("dots");
    place();
    if (k >= FAR.scale) return;
    const box = stage.getBoundingClientRect();
    const rs = steps.flatMap((n) => (n.tag === undefined ? [] : [n.tag.getBoundingClientRect()]));
    const near = (a: DOMRect, b: DOMRect) => a.left < b.right + 2 && b.left < a.right + 2 && a.top < b.bottom + 2 && b.top < a.bottom + 2;
    if (rs.some((a, i) => a.left < box.left || a.right > box.right || rs.slice(i + 1).some((b) => near(a, b)))) {
      stage.classList.add("dots");
      place();
    }
  };
  stage.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    grab = { x: e.clientX - ox, y: e.clientY - oy, sx: e.clientX, sy: e.clientY };
    moved = false;
  });
  window.addEventListener("pointermove", (e) => {
    if (grab === null) return;
    if (Math.abs(e.clientX - grab.sx) + Math.abs(e.clientY - grab.sy) > 4) {
      moved = true;
      stage.classList.add("drag");
    }
    if (moved) {
      touched = true;
      ox = e.clientX - grab.x;
      oy = e.clientY - grab.y;
      place();
    }
  });
  window.addEventListener("pointerup", () => {
    grab = null;
    stage.classList.remove("drag");
  });
  stage.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const r = stage.getBoundingClientRect();
        const [px, py] = [e.clientX - r.left, e.clientY - r.top];
        const nk = Math.max(0.1, Math.min(3, k * Math.exp(-e.deltaY * 0.004)));
        ox = px - ((px - ox) * nk) / k;
        oy = py - ((py - oy) * nk) / k;
        k = nk;
      } else {
        ox -= e.deltaX;
        oy -= e.deltaY;
      }
      touched = true;
      place();
    },
    { passive: false },
  );
  need<HTMLElement>("#fit").onclick = () => {
    touched = false;
    fit();
  };
  new ResizeObserver(() => {
    if (!touched) fit(); // 開いたときに、ビューアの大きさがまだ決まっていないことがある
  }).observe(left);

  need("#title").textContent = TL.workflow;
  need("#status").textContent = TL.status;
  need("#status").classList.toggle("bad", TL.status !== "completed");
  need("#failure").textContent = TL.failure ?? "";
  need("#when").textContent = `started ${TL.started.replace("T", " ").replace(/\.\d+Z$/, " UTC")}`;
  fit();
  seek(0, "open");
  setPlaying(true);
  // リンクで、時刻とステップを指して開ける: #t=<秒>&node=<id>
  const link = new URLSearchParams(location.hash.slice(1));
  if (link.has("t") || link.has("node")) {
    setPlaying(false);
    seek(toV(Number(link.get("t") ?? 0) * 1000), "open");
    const n = byId.get(link.get("node") ?? "");
    if (n !== undefined) pick(n);
  }
  requestAnimationFrame((now) => {
    last = now;
    requestAnimationFrame(tick);
  });
}
