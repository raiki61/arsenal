// 実行の再生のページの、記録の出来事と値から字と形を決める所。画面（DOM）に触らない。
// 答えの中の字の値は、欄の名前を見ずに値の形で見せ方を決める: 空白の無い 1 語で / か「.字」を含む値はパス（等幅の札）、字下げか // か /* で始まるか、; { } で終わる値はコード（等幅の塊）、ほかは Markdown の文。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import type { Item, Step } from "../timeline";

export type Agent = { num: string; c: string; name: string };

export const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
// 経過の長さ（秒か、分と秒）
export const span = (ms: number) => {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m${String(s % 60).padStart(2, "0")}s`;
};
// 形のある値（答えと、渡した値）の中で、札にする短い値か
export const short = (x: unknown) => x === null || x === undefined || typeof x === "number" || typeof x === "boolean" || (typeof x === "string" && x.length <= 40 && !x.includes("\n"));
// 並びの項目が、形のある値 1 つと、短い値だけなら、包みを開いて 1 つの項目にする（判定の lens と finding のように、包んだ物の横に札が付いた形）。
// 短い値は、包んだ物の短い値と一緒に、#番号の行の札になる。欄の名前は見ない。同じ名前の欄があるときは、消さないように開かない
export const flat = (x: unknown) => {
  if (!isObj(x)) return x;
  const all = Object.entries(x);
  const inner = all.filter(([, y]) => isObj(y));
  const rest = all.filter(([, y]) => !isObj(y));
  const body = inner[0]?.[1];
  if (inner.length !== 1 || !isObj(body) || !rest.every(([, y]) => short(y)) || rest.some(([k]) => k in body)) return x;
  return { ...Object.fromEntries(rest), ...body };
};
// 字の値の形（頭のコメントの決まり）。
export const looks = (s: string) => (/^\S+$/.test(s) && /\/|\.\w/.test(s) && !s.endsWith(".") ? "path" : /^[ \t]|^\/[/*]|[;{}]\s*$/.test(s) ? "code" : "text");
// コードの値を見せる形: 全部の行に共通する頭の空白と、末尾の空白を落とす（字は切らず、字下げの相対の形は保つ。空白だけの行は、共通の空白を数えない）。
// 値の頭の字下げが残ると、狭い幅で 1 行目が空白だけの行に折り返された
export const dedent = (s: string) => {
  const lines = s.trimEnd().split("\n");
  const cut = Math.min(...lines.filter((l) => l.trim() !== "").map((l) => (l.match(/^[ \t]*/)?.[0] ?? "").length));
  return lines.map((l) => l.slice(cut)).join("\n");
};
// 値が何を持つかを、形を知らずに 1 行で: 上の段の並びの名前と数。
export const count = (v: unknown) =>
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
export const sub = (n: Step, id: string): Agent => {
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
  return open.map((id) => sub(n, id).num);
};
// 記録の無い間の字。who は、返事を待っているサブエージェントの番号。数に読めないように、sub-agent の語を付ける（図の箱の「届いた数/入力の数」と並んで、待っている数に見えた）
const waiting = (who: string[]) => (who.length === 0 ? "no log entries" : `waiting for sub-agent${who.length > 1 ? "s" : ""} ${who.join(", ")}`);
// 一覧の行に出す、出来事の 1 行。行を変えない出来事は null
export const summary = (n: Step, it: Item): string | null => {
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
export const lull = (n: Step, it: Extract<Item, { k: "wait" }>, T: number) => {
  const what = waiting(pending(n, it.t));
  const on = T < it.t + it.d;
  return { on, text: on ? `${what} … ${span(T - it.t)}` : `${what} for ${span(it.d)}` };
};
