// 実行の再生の、記録の出来事 1 件を、会話の列の部品（DOM）にする所。ブラウザの中で動く。
// 画面の状態（いまの時刻、選んだステップ、追従しているか）を持たず、受け取ったステップと出来事だけから作る。会話の列のどこに置くか、飛び先の一覧にどう並べるかは、使う側が決める。
// 形と字は、オーナーが選んだデザイナーの試作のまま（左の欄の印で送り手を分ける: W はワークフロー、AI、番号の丸は sub-agent）。
// 試作と違うのは、答えの値の見せ方だけ: 試作は欄の名前（problem、path など）で見出しと等幅を決めたが、欄の名前は答えの形の側の知識なので、ここでは値の形で決める（words.ts の looks）。
// 試作に無い、同じ会話を続ける 2 つ目の AI のノード（ステップの続きの問い。開発ルールの「同じ AI への続きの問いは、ステップの中で、同じ会話に出す」）は、新しい形を作らず、試作の部品で見せる: 代わられた答えは、試作の 2 回答えた AI の灰の答え（replaced）、続けたことは、送った文の頭の行と飛び先の札の字。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import { isObj } from "../../common/json";
import { esc } from "../../figure/spans";
import type { Item, Piece, Resumes, Step } from "../timeline";
import { make } from "./dom";
import { delivers, hands } from "./state";
import { type Agent, count, dedent, flat, looks, short, sub, UNKNOWN } from "./words";

// 飛び先の一覧の組。この順に並べる
export const GROUPS = ["Answer", "Sent", "Sub-agents", "Calls"] as const;
// 飛び先の一覧の札 1 つ。group は組、at は飛び先。cls は札の形: ans は渡した答え（か出力）で組の先頭に置く、old は渡さなかった答え、amb は文に入れた形のある値（実行の入力、既定の値、ほかのステップの出力）、sm はサブエージェントの札。agent は、サブエージェントの札の束ね先
export type Jump = { group: (typeof GROUPS)[number]; text: string; at: Element; cls: "" | "ans" | "old" | "amb" | "sm"; agent?: Agent };
// 出来事 1 件を作った物。kind は、通（msg）、道具の行（tool。続く道具の行は 1 つの表にまとめる）、ほか（other。記録の無い間は、字は時刻で変わるので、空の行を作り、使う側が書く）
type Drawn = { node: HTMLElement; jumps: Jump[]; kind: "msg" | "tool" | "other" };
// 作るのに要る、ステップの外の事。to は、答えか出力を渡した先のステップ（渡していなければ空）。prev は、同じステップの 1 つ前の出来事
type Context = { to: string[]; clock: (ms: number) => string; prev?: Item };
// AI に渡した文は、Archon の記録に残らないので、今の定義に実行の値を入れて組み直した物だと、prompt の頭の行で断る（systemPrompt の頭の行には付けていない）
const REBUILT = "What the AI received is rebuilt from the workflow and step definitions in this repository, filled with the values from the run's records. Archon does not keep the text as sent.";

// Markdown の小さな一部だけを形にする: 囲んだコード（差分の行に色）、表（揃えたまま）、箇条と番号の並び、見出し、太字、`コード`。先に全部を無害な字にしてから、この形だけを戻す。ほかは書いたまま。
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
          (_, sp: string, mark: string, t: string) => `<span class="li" style="margin-left:${sp.length * 0.55}em"><span class="mk">${/^[-*] $/.test(mark) ? "•" : mark}</span><span>${t}</span></span>`,
        )
        .replace(/\n*^(#{1,6}) +(.*)$\n*/gm, '<span class="h">$2</span>')
        .replace(/\n{2,}/g, '<span class="gap"></span>')
        .replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>")
        .replace(/`([^`\n]+)`/g, (_, c: string) => `<code>${c.trim()}</code>`);
    })
    .join("");
  return d;
};
// 形のある値（答えと、渡した値）。形を知らずに、全部の欄を出す。短い値は札、パスとコードの字は等幅の塊（.code）、ほかは文。
const chip = (k: string, text: string) => {
  const c = make("span", "chip2");
  c.append(make("b", "", k), text);
  return c;
};
const value = (v: unknown): HTMLElement => {
  if (v === null || v === undefined || v === "") return make("span", "empty", "—");
  if (Array.isArray(v)) return arrayValue(v);
  if (!isObj(v)) return md(String(v));
  return objectValue(v);
};
// 並びの値: 短い値だけなら箇条、ほかは #番号のカード
const arrayValue = (v: unknown[]) => {
  if (v.length === 0) return make("span", "empty", "none");
  if (v.every((x) => typeof x !== "object" || x === null)) {
    const list = make("ul", "sl");
    for (const x of v) {
      const li = make("li");
      li.append(md(String(x)));
      list.append(li);
    }
    return list;
  }
  const box = make("div", "cards");
  v.forEach((x, i) => {
    const c = make("div", "card");
    c.append(make("div", "n", `#${i + 1}`), value(flat(x)));
    box.append(c);
  });
  return box;
};
// 欄のある値: 短い字の欄は札、ほかは名前の付いた塊
const objectValue = (v: Record<string, unknown>) => {
  const o = make("div", "obj");
  const chips = make("div", "chips");
  o.append(chips);
  for (const [k, x] of Object.entries(v)) {
    const plain = typeof x !== "string" || looks(x) === "text";
    if (short(x) && plain) {
      chips.append(chip(k, x === null || x === undefined || x === "" ? "none" : String(x)));
      continue;
    }
    o.append(field(k, x, plain));
  }
  if (chips.children.length === 0) chips.remove();
  return o;
};
// 札にしない欄 1 つ。plain でない字の値は、等幅の塊にする
const field = (k: string, x: unknown, plain: boolean) => {
  const nested = typeof x === "object";
  const f = make("div", `f${nested ? " nest" : ""}`);
  f.append(make("div", `k${nested ? " sec" : ""}`, k + (Array.isArray(x) ? ` (${x.length})` : "")), typeof x === "string" && !plain ? make("div", "code", dedent(x)) : value(x));
  return f;
};

// サブエージェントの色を、その色で塗る要素（番号の丸と、返事の通の送り手の印）に、CSS の変数 --agent で渡す。色は実行ごとに決まる値なので、CSS の class にしない
const paint = (el: HTMLElement, a: { c: string }) => {
  el.style.setProperty("--agent", a.c);
  return el;
};
// 番号の丸
export const disc = (a: { num: string; c: string }) => paint(make("span", "disc", a.num), a);
// 組み直した文: 定義に書いた字はそのまま、値の記号は、その名前の札の下に中身を出す。空の塊は作らない。値の直前の、見出しだけの字は、その値の塊へ移す。
// 形のある値（data）の塊だけ、色を変える。refs は、その値の塊（飛び先に足す物）と、その記号。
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
    const d = refPart(p, lead);
    lead = "";
    if ("value" in p) refs.push([p.ref, d]);
    box.append(d);
  });
  return { box, refs };
};
// 値の記号の塊: 記号の札と、その後ろの字（refNote）、移した見出し（lead）、中身
const refPart = (p: Extract<Piece, { ref: string }>, lead: string) => {
  const d = make("div", `part${"value" in p ? " data" : ""}`);
  const h = make("div", "ph");
  h.append(make("span", "", p.ref), refNote(p));
  d.append(h);
  if (lead.trim() !== "") d.append(md(lead.trim()));
  if ("value" in p) d.append(value(p.value));
  else if ("text" in p) d.append(md(p.text));
  return d;
};
// 記号の札の後ろの字: 記録に値が無いか、記録の側で切れたか、値が何を持つか
const refNote = (p: Extract<Piece, { ref: string }>) => {
  const cut = p.truncated ? " — cut short in the run's records" : "";
  return "missing" in p ? (cut === "" ? " — no value in the run's records" : `${cut}, before this value`) : `${"value" in p && count(p.value) !== "" ? ` — ${count(p.value)}` : ""}${cut}`;
};
// 前のノードの会話を分岐して続けた AI のノードに渡した文の、頭の行に足す字（said）と、飛び先の札に足す字（tag）。記録が続けたと書いていなければ、そう断る
const resumed = (r: Resumes | undefined) => {
  if (r === undefined) return { said: "", tag: "" };
  if (r.origin === "resumed") return { said: ` · continues the conversation of ${r.node}`, tag: " (continued)" };
  return { said: ` · to continue the conversation of ${r.node}; ${r.origin === undefined ? "the run's records do not say it did" : `the run's records say ${r.origin}`}`, tag: " (to continue)" };
};
// 道具の行の、呼んだ者を見分ける字。同じ者が続く行は、丸の代わりに縦の線にする
const caller = (it: Item) => (it.k !== "tool" ? undefined : typeof it.who === "string" ? it.who : it.who.sub);

// 通の出来事（記録の出来事のうち、道具の行とほか〔other〕でない物）
type Said = Exclude<Item, { k: "tool" | "round" | "iteration" | "until" | "error" | "skipped" | "warning" | "fail" | "wait" }>;
// 飛び先の札 1 つ
const jumpTo = (group: Jump["group"], text: string, at: Element, cls: Jump["cls"] = "", agent?: Agent): Jump => ({ group, text, at, cls, ...(agent === undefined ? {} : { agent }) });
const txt = (cls: string, text: string) => make("span", cls, text);
const drawn = (node: HTMLElement, ...jumps: Jump[]): Drawn => ({ node, kind: "msg", jumps });

// 出来事 1 件を作る。
export const render = (n: Step, it: Item, ctx: Context): Drawn => {
  const other = (node: HTMLElement): Drawn => ({ node, kind: "other", jumps: [] });
  switch (it.k) {
    case "tool":
      return { node: toolRow(n, it, ctx), kind: "tool", jumps: [] };
    case "round":
      return other(make("div", "round", `${it.node}: attempt ${it.attempt}`));
    case "iteration":
      return other(make("div", "round", it.run === undefined ? `${it.loop}: iteration ${it.n}` : `${it.loop}: child run ${it.n} (${it.run})`));
    case "until":
      return other(
        make(
          "div",
          "lull",
          `${it.loop}: until_bash after iteration ${it.n}: ${it.exit === undefined ? "no exit code in the run's records" : `exit ${it.exit}${it.exit === 0 ? " (the loop ends)" : ""}`}`,
        ),
      );
    case "error":
      return other(make("div", "err", `node failed\n${it.node}: ${it.error ?? "no reason in the run's records"}`));
    case "skipped":
      return other(make("div", "warn", `skipped: ${JSON.stringify(it.cause)}`));
    case "warning":
      return other(make("div", "warn", `warning from the provider: ${it.code}: ${it.message}`));
    case "fail":
      return other(make("div", "warn", `tool failed: ${it.text}`));
    case "wait":
      return other(make("div", "lull"));
    default:
      return message(n, it, ctx);
  }
};
// 道具の表の 1 行: 呼んだ者の印、道具、引数、時刻。引数がパスなら、フォルダを薄く、ファイル名を濃く
const toolRow = (n: Step, it: Extract<Item, { k: "tool" }>, ctx: Context) => {
  const row = make("div");
  let who: HTMLElement;
  if (typeof it.who !== "string") {
    const s = sub(n, it.who.sub);
    who = disc(s);
    who.title = s.name;
  } else if (it.who === "unsure") {
    who = disc({ num: "?", c: UNKNOWN });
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
  return row;
};
// 通の出来事を作る。答えか出力を渡した先（handed）は、答えと出力の頭の行に書く
const message = (n: Step, it: Said, ctx: Context): Drawn => {
  const when = `+${ctx.clock(it.t)}`;
  const handed = ctx.to.length > 0 ? `→ handed to ${ctx.to.join(", ")}` : "";
  switch (it.k) {
    case "system": {
      const { said, tag } = resumed(it.resumes);
      const m = bubble("wf", "W", "Workflow", `sent systemPrompt${said}`, parts(it.parts).box, when);
      return drawn(m, jumpTo("Sent", `systemPrompt${tag}`, m));
    }
    case "prompt": {
      // 値の塊の札は、prompt の札の後ろに並べる
      const { box, refs } = parts(it.parts);
      const rebuilt = txt("meta", "rebuilt from the definitions");
      rebuilt.title = REBUILT;
      const { said, tag } = resumed(it.resumes);
      const m = bubble("wf", "W", "Workflow", `sent prompt${said}`, box, when, { tag: rebuilt });
      return drawn(m, jumpTo("Sent", `prompt${tag}`, m), ...refs.map(([ref, d]) => jumpTo("Sent", ref, d, "amb")));
    }
    case "say":
      return drawn(bubble("me", "AI", "AI", "said", md(it.text), when));
    case "skill": {
      const m = bubble("", "AI", "AI", `calls skill ${it.name}`, md(it.text === "" ? "(no arguments)" : it.text), when);
      return drawn(m, jumpTo("Calls", "skill call", m));
    }
    case "ask": {
      const s = sub(n, it.id);
      const m = bubble("", "AI", "AI", s.name, md(it.text), when, { asks: s });
      return drawn(m, jumpTo("Sub-agents", "ask", m, "sm", s));
    }
    case "reply": {
      const s = sub(n, it.id);
      const m = bubble("", s, s.name, "replied", md(it.text), when);
      return drawn(m, jumpTo("Sub-agents", "reply", m, "sm", s));
    }
    case "out":
      return output(n, it, handed, when);
    case "answer":
      return answer(n, it, handed, when);
  }
};
// 通: 左の欄に送り手の印（from。ワークフローとスクリプトの出力が W、AI、サブエージェントの返事がその番号の丸）、カードの頭の行に「誰が（title）・役（role）・何をした（meta）」と、始まりからの時刻（when）。
// asks は、サブエージェントへの頼みの、頼んだ先（何をしたの所に、その丸と名前を出す）
const bubble = (cls: string, from: "W" | "AI" | Agent, title: string, meta: string, body: Element, when: string, opt: { asks?: Agent; role?: [string, string]; tag?: HTMLElement } = {}) => {
  const { asks, role } = opt;
  const m = make("div", cls === "" ? "msg" : `msg ${cls}`);
  const av = from === "W" ? make("div", "av wfav", "W") : from === "AI" ? make("div", "av aiav", "AI") : paint(make("div", "av sav", from.num), from);
  const w = make("div", "who");
  w.append(txt("ttl", title));
  if (role !== undefined) w.append(txt(`role ${role[0]}`, role[1]));
  if (asks !== undefined) w.append(txt("meta", "asks"), disc(asks), txt("meta to", meta));
  else if (meta !== "") w.append(txt("meta", meta));
  if (opt.tag !== undefined) w.append(opt.tag);
  w.append(txt("when", when));
  const bd = make("div", "body");
  bd.append(body);
  const b = make("div", "bub");
  b.append(w, bd);
  m.append(av, b);
  return m;
};
// スクリプトのステップの出力。頭の行は、ステップの名前と、渡した先
const output = (n: Step, it: Extract<Item, { k: "out" }>, handed: string, when: string) => {
  const body = "value" in it ? value(it.value) : "missing" in it ? make("span", "empty", "no output in the run's records") : it.text === "" ? value("") : md(`\`\`\`\n${it.text}\n\`\`\``);
  const m = bubble("answer", "W", n.id, `${handed}${"truncated" in it && it.truncated ? " (cut short in the run's records)" : ""}`, body, when, { role: ["ans", "OUTPUT"] });
  return drawn(m, jumpTo("Answer", "output", m, "ans"));
};
// AI の答え。渡さなかった答え（state.ts の hands。答えを 2 回出した AI の 1 回目と、同じ会話を続ける 2 つ目の AI のノードに代わられた答え）は、灰にし、渡した先を書かない
const answer = (n: Step, it: Extract<Item, { k: "answer" }>, handed: string, when: string) => {
  const all = n.items.filter((x) => x.k === "answer");
  const nth = all.indexOf(it) + 1;
  const old = !hands(it);
  const which = all.length > 1 ? `${nth} of ${all.length}${it.used === undefined ? "" : ` · ${it.used ? "used" : "replaced"}`}` : "";
  const to = old ? "" : deliveredTo(n, handed);
  const m = bubble(old ? "answer old" : "answer", "AI", "AI", `${[which, count(it.value)].filter((x) => x !== "").join(" · ")}${to}`, value(it.value), when, {
    role: old ? ["old", "ANSWER"] : ["ans", "ANSWER"],
  });
  return drawn(m, old ? jumpTo("Answer", `answer ${nth} (replaced)`, m, "old") : jumpTo("Answer", "answer", m, "ans"));
};
// 渡した答えの頭の行に足す、渡した先の字。失敗したステップは何も渡していない
const deliveredTo = (n: Step, handed: string) => (!delivers(n) ? "" : handed !== "" ? ` ${handed}` : n.returns === true ? " → returned by the workflow" : "");
