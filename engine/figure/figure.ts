// 流れの図。ワークフローごとに、段をカード、depends_on を線にした図を、YAML から作る（docs/flows/<名前>.svg と <名前>.html と、組んだ位置の控えの <名前>.json）。
// SVG は PR の画面で見る物。HTML は同じ SVG に、ステップごとの、AI に渡る文（組み立てた結果）を足した 1 枚で、カードを押すと図の上に重なって開く（HTML の dialog。閉じるボタン、Esc、ダイアログの外を押すかで閉じる）。
// 使い方: bun run --cwd dev fix が、作り直して書く。bun run --cwd dev check は --check を付けて呼び、書かずに比べて、違えば失敗する（Biome の check と --write の分け方と同じ）。
// 足した訳: ワークフローの YAML は、ステップを include: で取り込むので、1 枚だけ読んでも流れが分からず、オーナーが PR #48 の流れを追えなかった（issue #54）。
// 手で書いた流れの説明は、YAML が変わるたびに直す写しになるので、図は YAML から作り、写しを持たない（開発ルール 1.5）。
// ここが持つのは、描き方（色、形、並べ方）だけである。ほかの知識は、持ち主から引く: 置き場のフォルダの名前と部品の種類の呼び方（KINDS）は展開（engine/expand/）、
// モデルの値は aliases.yaml。AI に渡る文と、その中の部品ごとの範囲は、つなぐコード（engine/assemble/assemble.ts の parts）を呼んで作る（つなぎ方を、ここに写さない）。
// 箱の位置と線の道筋は、配置の道具（ELK の layered。elkjs を dev/package.json で版を固定）に任せ、ここは計算せずに描くだけにする。見た目は、オーナーが選んだ試作を下限にした。
// 作り方は 2 段: 組む（build。YAML を、箱と線と位置のデータ Figure にする）と、描く（draw。Figure を SVG と HTML の字にする）。図の上に別の物を重ねて描く物は、Figure を受け取り、HTML を読まない。配置の道具の無い所で図を組むときは、位置を控えから引く load で Figure を得る。
// 組むときは、同じ箱と線を、名前だけを入れる小さな箱でもう 1 度並べる（Figure の compact）。カードの中身を見せずに流れを小さく見せる物は、それを描く（カードの配置を縮めると、字が読めないか、箱と線が合わない）。
// 入れた日: 2026-12-09
// 外す条件: Archon が、1 本のワークフローの中の段を図にして出せるようになったら（いまの archon pack graph は、ワークフロー同士のつながりだけを出す）。
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ElkExtendedEdge, ElkNode } from "../../dev/node_modules/elkjs/lib/elk-api";
import { FIELDS, parts } from "../assemble/assemble";
import { KINDS, NAME, PLACE } from "../expand/expand";
import { esc, fields, layers, render as renderSpans, spans } from "./spans";
import { STYLE } from "./style";
import { viewer } from "./viewer";

export const FLOWS = "docs/flows"; // 図の置き場。中身は全部ここで作るので、ワークフローの無い図は消す

// ワークフローかステップの YAML 1 枚のうち、読む所。inputs は、入力の名前と宣言（default は、渡されなかったときの値）。returns は、結果を返すワークフローとステップだけが書く。
type Node = Record<string, unknown> & { id: string; depends_on?: string[]; include?: string; workflow?: string; with?: Record<string, unknown> };
type Doc = { inputs?: Record<string, { default?: unknown } | null>; returns?: string; nodes: Node[] };
// 定義の YAML を 1 枚読む。file は、repo の根からのパス。ワークフローとステップの置き場のパスは、ここだけで組む。
const readDoc = (repo: string, file: string): Doc => Bun.YAML.parse(readFileSync(join(repo, file), "utf8")) as Doc;
export const workflowFile = (name: string) => `${PLACE.workflow}/${name}.yaml`;
const readStep = (repo: string, include: string): Doc => readDoc(repo, `${PLACE.step}/${include}.yaml`);
// AI のノード（prompt: を持つ物）か。
const isAi = (node: Node): node is Node & { prompt: string } => typeof node.prompt === "string";
// ワークフローの YAML が、ステップの入力に渡す値（取り込むノードの with:）のうち、字の値を名前で引く。字でない値（並びなど）を渡すワークフローは、まだ無い。来たら、記号のまま出る。
const stringsOf = (passed: Record<string, unknown>) => (name: string) => (typeof passed[name] === "string" ? passed[name] : undefined);
// 取り込んだステップの中のノードの、記録に出る名前（<箱の id>__<ノードの id>。Archon の文書 reference/workflow-language.md の「Namespacing」）。
const inner = (box: string, id: string) => `${box}__${id}`;
type Card = { w: number; h: number; draw: (x: number, y: number, h: number) => string; dialog?: { id: string; html: string } }; // draw の h は、配置で決まった高さ（揃えて伸ばしたカードが使う）。dialog は、HTML 版でカードを押すと開く中身と、その名前
export type Point = { x: number; y: number };
type Aliases = Record<string, Record<string, string>>;
// ワークフローのノードで、図にするキー（と、図にしないと決めたキー）。ほかのキー（when:、loop_group: など）が来たら、黙って落とさずに止め、ここを広げる。
const KNOWN = new Set(["id", "depends_on", "include", "script", "workflow", "runtime", "with", "output_format"]);
// ステップの AI のノードで、図にするキー（と、図にしないと決めたキー）。ほかのキーが来たら、同じく止める（skills: と plugins: を黙って落とし、渡した道具が図から読めなかった。issue #56）。
const KNOWN_AI = new Set(["id", "depends_on", "context", "model", "allowed_tools", "skills", "plugins", "systemPrompt", "prompt", "output_type", "output_format"]);

// ---- 描き方 ----
// 部品の種類の色。tint は札と範囲の薄い地の元の色、deep はその地の上で読める字の色。SVG の札も、開いた文の札も、ここから引く。
const COLOR: Record<keyof typeof KINDS, { tint: string; deep: string }> = {
  personas: { tint: "#8b5cf6", deep: "#6d28d9" },
  knowledge: { tint: "#0ea5e9", deep: "#0369a1" },
  policies: { tint: "#10b981", deep: "#047857" },
  instructions: { tint: "#f59e0b", deep: "#b45309" },
  "runtime-notes": { tint: "#64748b", deep: "#475569" },
};
// 色の決まり。図と HTML で同じ物を使う。
const INK = { strong: "#0f172a", body: "#334155", muted: "#64748b", faint: "#94a3b8", line: "#e2e8f0", soft: "#f1f5f9", accent: "#4f46e5", bg: "#f8fafc" }; // bg は、図の地の色
export const FONT = "Inter,'Noto Sans JP','Hiragino Sans',system-ui,sans-serif";
// 色（INK）を CSS の変数にした宣言。流れの図の HTML と、再生のページが、:root に入れる。
export const VARS = Object.entries(INK)
  .map(([name, color]) => `--${name}:${color}`)
  .join(";");
const width = (body: string, px: number) => [...body].reduce((sum, c) => sum + (c.charCodeAt(0) > 255 ? px : px * 0.6), 0); // 字の幅の見積もり（全角は 1 字、半角は 0.6 字）
const text = (x: number, y: number, body: string, attrs: string) => `<text x="${x}" y="${y}" ${attrs}>${esc(body)}</text>`;
const HEAD = 92; // SVG 版の、頭の見出しの高さ
const FRAME = { top: 48, side: 18 }; // 呼んだワークフローの枠の、見出しと余白
const card = (x: number, y: number, w: number, h: number) => `<rect class="card" x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#fff" stroke="${INK.line}" filter="url(#lift)"/>`;
const chipWidth = (label: string, px = 10) => width(label, px) + 14;
const chip = (x: number, y: number, label: string, fill: string, color: string, px = 10, stroke?: string) => {
  const w = chipWidth(label, px);
  return `<rect x="${x}" y="${y}" width="${w}" height="18" rx="6" fill="${fill}"${stroke === undefined ? "" : ` stroke="${stroke}"`}/>${text(x + w / 2, y + 12.5, label, `text-anchor="middle" font-size="${px}" font-weight="600" fill="${color}"`)}`;
};

const pill = (label: string): Card => {
  const w = Math.max(96, width(label, 12.5) + 36);
  return {
    w,
    h: 32,
    draw: (x, y) =>
      `<rect x="${x}" y="${y}" width="${w}" height="32" rx="16" fill="${INK.accent}"/>${text(x + w / 2, y + 20.5, label, 'text-anchor="middle" fill="#fff" font-size="12.5" font-weight="600"')}`,
  };
};
const scriptCard = (id: string, script: string): Card => {
  const sub = `スクリプト ${script}`;
  const w = Math.max(180, width(id, 13) + 76, width(sub, 11) + 76);
  const draw = (x: number, y: number) =>
    card(x, y, w, 54) +
    `<rect x="${x + 14}" y="${y + 13}" width="28" height="28" rx="8" fill="${INK.soft}"/>` +
    text(x + 28, y + 31, "{ }", `text-anchor="middle" font-size="11" font-weight="700" fill="${INK.muted}"`) +
    text(x + 54, y + 24, id, `font-size="13" font-weight="700" fill="${INK.strong}"`) +
    text(x + 54, y + 41, sub, `font-size="11" fill="${INK.muted}"`);
  return { w, h: 54, draw };
};
const frame = (x: number, y: number, w: number, h: number, id: string, workflow: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="#eef2ff" fill-opacity="0.6" stroke="#c7d2fe" stroke-dasharray="5 5"/>` +
  text(x + FRAME.side, y + 22, `ワークフロー ${workflow} を呼ぶ`, 'font-size="12" font-weight="700" fill="#4338ca"') +
  text(x + FRAME.side, y + 38, id, 'font-size="10.5" fill="#818cf8"');

// ステップのカード。AI のノード（prompt: を持つ物）と、その前に部品を並べるスクリプトのノードを、1 枚に描く。
// AI に渡る文は、つなぐコードを呼んで作る。repo は、部品を読む根。passed は、ワークフローの YAML が、このステップの入力に渡す値（取り込むノードの with:）。
function stepCard(id: string, step: string, doc: Doc, aliases: Aliases, repo: string, passed: Record<string, unknown>): Card {
  const ai = doc.nodes.find(isAi) as (Node & { prompt: string; model: string; systemPrompt?: string; allowed_tools?: string[]; context?: string; skills?: string[]; plugins?: string[] }) | undefined;
  const assemble = doc.nodes.find((node) => typeof node.script === "string") as (Node & { script: string; with: Record<string, string[]> }) | undefined;
  if (ai === undefined || assemble === undefined) throw new Error(`${step}: AI のノードと、部品を並べるスクリプトのノードが無い`);
  if (assemble.script !== "assemble") throw new Error(`${step}: 部品を並べるスクリプトが ${assemble.script}。図が範囲を出せるのは、つなぐコード（assemble）だけ。engine/figure/figure.ts を広げる`);
  const unknown = Object.keys(ai).filter((key) => !KNOWN_AI.has(key));
  if (unknown.length > 0) throw new Error(`${step} の ${ai.id}: 図にしていないキー（${unknown.join(", ")}）。engine/figure/figure.ts を広げる`);
  // 部品の並びの見出し。その並びが入る、AI のノードの欄の名前（開いた文の見出しと同じ字）にする。入る先が無ければ、with: の欄の名前のまま。
  const into = (key: string) => (["systemPrompt", "prompt"] as const).find((name) => fields(ai[name] ?? "", assemble.id).includes(key)) ?? key;
  const groups = Object.entries(assemble.with).map(([key, names]) => ({
    title: into(key),
    materials: names.map((name) => {
      const [kind = "", ...rest] = name.split("/");
      if (!Object.hasOwn(KINDS, kind)) throw new Error(`${step}: 部品 ${name} の種類（${kind}）が engine/expand/expand.ts の KINDS に無い`);
      const known = kind as keyof typeof KINDS;
      return { label: KINDS[known], color: COLOR[known].tint, deep: COLOR[known].deep, name: rest.join("/"), path: name };
    }),
  }));
  const alias = aliases[ai.model];
  if (alias === undefined) throw new Error(`${step}: モデルの別名 ${ai.model} が aliases.yaml に無い`);
  const model = `${alias.model} · effort ${alias.effort ?? "-"}`;
  const detail = [ai.model, ...(ai.context === "fresh" ? ["新しい会話"] : [])].join("  ·  ");
  // 渡す道具（使えるツール、スキル、プラグイン）。YAML の値をそのまま、AI の箱の中に、札を付けた行で出す（ツールは 1 行にまとめ、スキルとプラグインは 1 つ 1 行）。書いていない物の行は出さない。
  const allowed = ai.allowed_tools ?? [];
  const tools = [
    ...(allowed.length === 0 ? [] : [{ label: "ツール", name: allowed.join(" / ") }]),
    ...(ai.skills ?? []).map((name) => ({ label: "スキル", name })),
    ...(ai.plugins ?? []).map((name) => ({ label: "プラグイン", name })),
  ];
  const col = Math.max(0, ...groups.flatMap((group) => group.materials.map((m) => chipWidth(m.label)))); // 部品の名前を、いちばん広い札の右で縦に揃える
  const rows = groups.reduce((sum, group) => sum + 1 + group.materials.length, 0);
  const w = Math.max(
    280,
    width(id, 15) + width(step, 10) + 70,
    width(model, 12) + 80,
    width(detail, 10.5) + 50,
    ...tools.map((tool) => chipWidth(tool.label, 9.5) + width(tool.name, 11) + 52),
    ...groups.flatMap((group) => group.materials.map((m) => width(m.name, 11.5) + col + 46)),
  );
  const box = 44 + (tools.length === 0 ? 0 : 4 + tools.length * 22); // AI の箱の高さ。道具の行 1 つにつき 22、行があれば下の余白に 4 を足す
  const h = 52 + rows * 24 + 20 + box; // 中身が入る最小の高さ。配置で伸ばされたら、AI の箱を下の端に置く
  const draw = (x: number, y: number, h: number) => {
    const out = [
      card(x, y, w, h),
      text(x + 16, y + 28, id, `font-size="15" font-weight="700" fill="${INK.strong}"`),
      chip(x + w - 14 - chipWidth(step), y + 14, step, INK.soft, INK.muted),
      `<line x1="${x + 16}" y1="${y + 44}" x2="${x + w - 16}" y2="${y + 44}" stroke="${INK.soft}"/>`,
    ];
    let top = y + 52;
    for (const group of groups) {
      out.push(text(x + 16, top + 13, group.title, `font-size="10.5" font-weight="600" letter-spacing="0.3" fill="${INK.muted}"`));
      top += 24;
      for (const m of group.materials) {
        out.push(chip(x + 16, top, m.label, `${m.color}1f`, m.deep), text(x + 24 + col, top + 13, m.name, `font-size="11.5" fill="${INK.body}"`));
        top += 24;
      }
    }
    top = y + h - 14 - box;
    out.push(`<rect x="${x + 12}" y="${top}" width="${w - 24}" height="${box}" rx="10" fill="#f5f3ff" stroke="#ede9fe"/>`);
    out.push(chip(x + 22, top + 8, "AI", "#7c3aed", "#fff", 9.5));
    out.push(text(x + 52, top + 20.5, model, 'font-size="12" font-weight="600" fill="#4c1d95"'));
    out.push(text(x + 22, top + 37, detail, `font-size="10.5" fill="${INK.muted}"`));
    tools.forEach((tool, i) => {
      const at = top + 44 + i * 22;
      // 道具の札は、部品の札（塗り）と見分けるために、白地に枠の形にする
      out.push(chip(x + 22, at, tool.label, "#fff", "#5b21b6", 9.5, "#ddd6fe"), text(x + 30 + chipWidth(tool.label, 9.5), at + 13, tool.name, `font-size="11" font-weight="500" fill="${INK.body}"`));
    });
    return out.join("");
  };
  // AI に渡る文。スクリプトの出力（$<id>.output.<欄>）は、動かした結果で埋め、部品ごとの範囲に分けて出す。ほかの $ の記号は、動かすときに入る値なので、置き札にする。
  // 範囲の並べ方と HTML の形は、spans.ts にある。ここは、つなぐコードの返す範囲と、札の字と色を渡すだけ。
  const tags = new Map(groups.flatMap((group) => group.materials.map((m) => [m.path, { label: `${m.label}  ${m.path}`, color: m.color, deep: m.deep }])));
  const fill = (template: string) => {
    try {
      // つなぐコードが返す欄（FIELDS）のうち、with: に並びのある欄だけが、範囲を持つ
      const list = spans(
        template,
        assemble.id,
        (field) => ((FIELDS as readonly string[]).includes(field) && assemble.with[field] !== undefined ? parts(repo, assemble.with[field]) : undefined),
        stringsOf(passed),
      );
      const tag = (path: string) => {
        const found = tags.get(path);
        if (found === undefined) throw new Error(`部品 ${path} の札が無い`); // 範囲の部品は with: の物なので、起きない
        return found;
      };
      return renderSpans(list, tag, { label: "ステップの YAML が書いた字", color: INK.faint, deep: INK.muted }, { label: "ワークフローの YAML が渡す値", color: INK.muted, deep: INK.muted });
    } catch (error) {
      throw new Error(`${step}: ${error instanceof Error ? error.message : error}`);
    }
  };
  const shown = [...(ai.systemPrompt === undefined ? [] : [["systemPrompt", ai.systemPrompt]]), ["prompt", ai.prompt]] as [string, string][];
  const body = shown.map(([key, template]) => `<h3>${key}</h3>\n<div class="text">${fill(template)}</div>`).join("\n");
  const head = `<header><h2>${esc(id)}<small>${esc(step)}</small></h2><form method="dialog"><button type="button" class="close" data-go="-1" title="前のステップ（←）" aria-label="前のステップ">‹</button><button type="button" class="close" data-go="1" title="次のステップ（→）" aria-label="次のステップ">›</button><button type="submit" class="close" aria-label="閉じる">×</button></form></header>`;
  const name = esc(`step-${id}`); // id の字をそのまま使う（/ を替えると、別の id と重なりうる）
  return {
    w,
    h,
    draw,
    dialog: {
      id: name,
      html: `<dialog id="${name}">\n${head}\n<section tabindex="-1">\n<p class="legend">右の札は、その範囲の字の出どころ（部品、ステップの YAML、ワークフローの YAML）。<mark>$…</mark> は動かすときに入る値</p>\n${body}\n</section>\n</dialog>`,
    },
  };
}

// HTML 版の、ページの中のスクリプト。viewer.ts の関数を字にして、その場で呼ぶ形で埋める（中身の説明は、viewer.ts の頭）。
// 字にした物は、bun が型を外して整えた形になる。bun の版（.bun-version）を上げて形が変わったら、図を作り直す。
const VIEWER = `(${viewer.toString()})();`;
// 線の折れ目を丸める。図の線を描く物が、同じ形で描くのに使う。
export function path(points: Point[]): string {
  const far = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y); // 線は縦か横なので、これが長さ
  return points
    .map((p, i) => {
      const prev = points[i - 1];
      const next = points[i + 1];
      if (prev === undefined) return `M${p.x} ${p.y}`;
      if (next === undefined) return `L${p.x} ${p.y}`;
      const r = Math.min(8, far(prev, p) / 2, far(p, next) / 2); // 短い区間では、行き過ぎて戻らないように丸みを小さくする
      return `L${p.x - Math.sign(p.x - prev.x) * r} ${p.y - Math.sign(p.y - prev.y) * r} Q${p.x} ${p.y} ${p.x + Math.sign(next.x - p.x) * r} ${p.y + Math.sign(next.y - p.y) * r}`;
    })
    .join(" ");
}

const LAYOUT = {
  "elk.algorithm": "layered",
  "elk.direction": "DOWN",
  "elk.edgeRouting": "ORTHOGONAL",
  "elk.hierarchyHandling": "INCLUDE_CHILDREN", // 呼んだワークフローの枠をまたぐ線も、まとめて引かせる
  "elk.spacing.nodeNode": "28",
  "elk.layered.spacing.nodeNodeBetweenLayers": "48",
  "elk.layered.nodePlacement.strategy": "BRANDES_KOEPF",
};

// HTML 版の CSS。決まりは style.ts に書き、ここは、色（INK）と字体（FONT）を変数にして 1 度だけ渡す。
const CSS = `:root{${VARS};--font:${FONT}}${STYLE}`;
// 線の矢じりと、カードの影。図の本体が使うので、SVG 版にも HTML 版にも入れる。載せた箱の線の矢じり（LIT）は、HTML 版だけに入れる。
export const DEFS =
  `<marker id="ar" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0.5 L7,4 L0,7.5 z" fill="#cbd5e1"/></marker>` +
  '<filter id="lift" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.07"/></filter>';
const LIT = `<marker id="ar-on" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0.5 L7,4 L0,7.5 z" fill="${INK.accent}"/></marker>`;
const PAD = 28; // 図の本体の周りの余白

// 組んだ図。ワークフロー 1 本を、箱と線と、その位置にした物。描く関数（draw）と、同じ図の上に重ねて描く物が引く。
// 位置は、図の本体の左上を原点にした値（描くときに足す余白と見出しを含まない）。id は、ワークフローのノードの id を、呼んだワークフローの枠の id と / でつないだ物。
// 入口の札と返す物の札の id は、(入力) と (返す)。
export type Frame = { id: string; workflow: string; x: number; y: number; w: number; h: number }; // 呼んだワークフローの枠。workflow は、呼んだワークフローの名前
export type Box = { id: string; x: number; y: number; h: number; card: Card; work?: Work }; // カード 1 枚。幅は card.w。h は配置で決まった高さ（同じ段で揃えて伸ばすと、card.h より高い）
export type Edge = { from: string; to: string; points: Point[] }; // 線 1 本。from と to は、箱か枠の id。points は、始めから終わりまでの折れ目
export type Figure = { workflow: string; w: number; h: number; frames: Frame[]; boxes: Box[]; edges: Edge[]; compact: Compact }; // 枠と箱の並びは、YAML に書いた順（呼んだワークフローの中の物は、枠の位置に入る。入口と返す物の札は最後）
type Spot = { id: string; x: number; y: number; w: number; h: number }; // 箱 1 つの位置と大きさ
// 名前の箱の図。図の本体のワークフローのノードの箱（work を持つ箱）だけを、名前の箱（NAMEBOX）の大きさで並べ直した物と、その箱どうしの線。位置は、この図の左上が原点。
// 呼んだワークフローの枠と中の箱、入口と返す物の札は入れない（動かしたときの形を持たない）。
export type Compact = { w: number; h: number; boxes: Spot[]; edges: Edge[] };
// 名前の箱の大きさの決まり。名前の字の大きさ（px）、名前の左右に空ける幅（左に印を 1 つ置ける幅）、高さ（名前の行と、その下の 1 行）。名前の箱を描く物は、同じ値で描く。
export const NAMEBOX = { px: 11.5, side: 16, min: 64, h: 42 };
const nameBox = (id: string) => ({ w: Math.max(NAMEBOX.min, Math.ceil(width(id, NAMEBOX.px)) + NAMEBOX.side * 2), h: NAMEBOX.h }); // 字の幅は、カードと同じ見積もり（全角 1 字、半角 0.6 字。字体の実際より広め）
// 名前の箱の図の、配置の道具の設定。間隔を詰め（6 つが横に並ぶ段で、図を狭い欄に入る幅に近づける）、同じ箱に入る線と出る線を 1 か所にまとめる（まとめないと、8 本の線を待つ箱の上で矢じりが重なって読めなかった）。
const COMPACT_LAYOUT = { ...LAYOUT, "elk.spacing.nodeNode": "12", "elk.layered.spacing.nodeNodeBetweenLayers": "32", "elk.layered.mergeEdges": "true" };
// 箱の、動かしたときの形。図の上に重ねる物が、実行の記録を箱に結び、AI に渡った文を実行の値で埋めるのに使う。図の本体のワークフローのノードの箱にだけ付く（呼んだワークフローの中の箱と、入口と返す物の札には無い）。
// nodes は、記録に出るノード（取り込んだステップの中のノードの名前は inner の形）と、AI のノードなら、渡す文（system は systemPrompt）。
// exit は、箱の済みと出力を決めるノードの名前（取り込んだステップなら returns のノード。returns が無ければ、最後のノード）。種類（AI のステップかスクリプトか）と依存は、使う側が nodes と、箱どうしの線から出す。
type Work = { exit: string; nodes: { name: string; ai?: { system?: Chunk[]; prompt: Chunk[] } }[] };
// AI に渡る文の、ひと続き。text は、定義に書いた字。ほかは $ の記号（ref）で、値の出どころを付ける: node は、記録のノードの出力（path は、出力の JSON の中の欄の道）。
// input は、実行に渡す入力の名前。value は、定義が決めた値（入力の既定の値か、ワークフローがステップの入力に渡す、字でない値。無ければ undefined）。出どころの無い記号（$ARTIFACTS_DIR など、Archon が動かすときに入れる値）は、ref だけ。
export type Chunk = { text: string } | { ref: string; node: string; path: string[] } | { ref: string; input?: string; value: unknown };

// repo のワークフロー 1 本の、カードと、配置の道具に渡す箱と線（位置はまだ無い）。
// ワークフローとステップの YAML に、図にしていないキーや、無い物の名指しがあれば、止める。
function compose(repo: string, workflow: string): { cards: Map<string, Card>; frames: Map<string, string>; steps: ElkNode[]; laid: ElkNode; small: ElkNode; works: Map<string, Work> } {
  const aliases = (Bun.YAML.parse(readFileSync(join(repo, "aliases.yaml"), "utf8")) as { aliases: Aliases }).aliases;
  const cards = new Map<string, Card>();
  const frames = new Map<string, string>(); // 枠の id と、呼んだワークフローの名前
  const steps: ElkNode[] = []; // ステップのカードの箱（呼んだワークフローの中の物も）。配置の後で、同じ段の物の高さを揃える
  const edges: [string, string][] = [];
  // 1 本のワークフローの段を足し、その YAML と、入口の段と、親へ返す段（returns）と、カードの段ごとの済ませるノード（finals）を返す。呼んだワークフローは、枠の中に同じく足す。
  const add = (name: string, prefix: string, calling: string[]): { doc: Doc; nodes: ElkNode[]; entries: string[]; exit?: string; finals: Map<string, { node: Node; exit: string; step?: Doc }> } => {
    if (calling.includes(name)) throw new Error(`${[...calling, name].join(" → ")}: ワークフローの呼び出しが輪になっている`);
    const file = workflowFile(name);
    if (!existsSync(join(repo, file))) throw new Error(`${calling.at(-1)}: 呼んだワークフロー ${name}（${file}）が無い`);
    const doc = readDoc(repo, file);
    const nodes: ElkNode[] = [];
    const exits: Record<string, string> = {}; // 段の id と、そこから線が出る箱。箱に入る線は、いつもその段の箱（prefix + id）に入る
    // カードの段の id と、その段を済ませるノードの、記録に出る名前（exit）と、取り込んだステップの YAML。Work と、ワークフローの値の中の出力の記号の両方が引く
    const finals = new Map<string, { node: Node; exit: string; step?: Doc }>();
    for (const node of doc.nodes) {
      const id = `${prefix}${node.id}`;
      const unknown = Object.keys(node).filter((key) => !KNOWN.has(key));
      if (unknown.length > 0) throw new Error(`${name} の ${node.id}: 図にしていないキー（${unknown.join(", ")}）。engine/figure/figure.ts を広げる`);
      if (typeof node.workflow === "string") {
        const called = add(node.workflow, `${id}/`, [...calling, name]);
        frames.set(id, node.workflow);
        nodes.push({ id, children: called.nodes, layoutOptions: { ...LAYOUT, "elk.padding": `[top=${FRAME.top},left=${FRAME.side},bottom=${FRAME.side},right=${FRAME.side}]` } }); // 間隔の設定は子の箱に引き継がれないので、枠にも渡す
        exits[node.id] = called.exit ?? id; // 親から読めるのは、呼んだワークフローの returns だけなので、線はそこから出す。returns が無ければ、枠から出す
        continue;
      }
      let card: Card;
      if (typeof node.include === "string") {
        const step = readStep(repo, node.include);
        card = stepCard(id, node.include, step, aliases, repo, (node.with ?? {}) as Record<string, unknown>);
        finals.set(node.id, { node, exit: inner(node.id, step.returns ?? step.nodes.at(-1)?.id ?? ""), step });
      } else if (typeof node.script === "string") {
        card = scriptCard(id, node.script);
        finals.set(node.id, { node, exit: node.id });
      } else throw new Error(`${name} の ${node.id}: 図にしていない種類のノード。engine/figure/figure.ts を広げる`);
      cards.set(id, card);
      const box: ElkNode = { id, width: card.w, height: card.h };
      if (typeof node.include === "string") steps.push(box);
      nodes.push(box);
      exits[node.id] = id;
    }
    const exit = (from: string, of: string) => {
      const found = exits[from];
      if (found === undefined) throw new Error(`${name}: ${of} の ${from} が無い`);
      return found;
    };
    for (const node of doc.nodes) for (const from of node.depends_on ?? []) edges.push([exit(from, "depends_on"), `${prefix}${node.id}`]);
    const entries = doc.nodes.filter((node) => (node.depends_on ?? []).length === 0).map((node) => `${prefix}${node.id}`);
    return { doc, nodes, entries, exit: doc.returns === undefined ? undefined : exit(doc.returns, "returns"), finals };
  };
  const top = add(workflow, "", []);
  const { doc, finals } = top;
  // 図の本体のワークフローのノードの箱ごとの、動かしたときの形（Work）。呼んだワークフローの中の箱には付けない（記録のノードの名前の付き方を、確かめていない）。
  const works = new Map<string, Work>();
  // 記号の出どころ。ステップの文の記号は、そのステップの中のノードの出力か、ステップの入力（渡されなければ、ステップの既定の値）。
  // ステップの入力に、ワークフローが渡す値の中の記号は、ワークフローのノードの出力（取り込んだステップなら、その出力を返すノード）か、実行に渡す入力（渡されなければ、ワークフローの既定の値）。
  // 後の段を指す記号もあるので、段を全部足してから作る。
  for (const [id, { node, exit: final, step }] of finals) {
    const passed = node.with ?? {};
    const chunks = (template: string): Chunk[] =>
      layers(template, stringsOf(passed)).map((layer): Chunk => {
        if (layer.from !== "input") return { text: layer.text };
        const { at } = layer;
        const { ref } = at;
        if (layer.within === "workflow") {
          if ("node" in at) return { ref, node: finals.get(at.node)?.exit ?? at.node, path: at.path };
          return at.input === undefined ? { ref, value: undefined } : { ref, input: at.input, value: doc.inputs?.[at.input]?.default };
        }
        if ("node" in at) return { ref, node: inner(id, at.node), path: at.path };
        return { ref, value: at.input === undefined ? undefined : passed[at.input] !== undefined ? passed[at.input] : step?.inputs?.[at.input]?.default };
      });
    const own =
      step === undefined
        ? [{ name: id }]
        : step.nodes.map((n) => ({
            name: inner(id, n.id),
            ...(isAi(n) ? { ai: { ...(typeof n.systemPrompt === "string" ? { system: chunks(n.systemPrompt) } : {}), prompt: chunks(n.prompt) } } : {}),
          }));
    works.set(id, { exit: final, nodes: own });
  }
  // 入力と、返す物のラベル。返す物は、returns を書いたワークフローにだけ出す。
  // 頭の札は「開始」。線は、前を待たずに動き出す段へ引く（入力の値の行き先ではない。値をどの段が使うかは、段の開いた文に $INPUTS.<名前> で出る）。入力の名前は、札に添える。
  const inputs = Object.keys(doc.inputs ?? {});
  const ends: [string, Card][] = [["(入力)", pill(["開始", ...(inputs.length === 0 ? [] : [`入力 ${inputs.join(" ")}`])].join("  ·  "))]];
  for (const entry of top.entries) edges.push(["(入力)", entry]);
  if (top.exit !== undefined) {
    ends.push(["(返す)", pill(`返す  ${doc.returns}`)]);
    edges.push([top.exit, "(返す)"]);
  }
  for (const [id, card] of ends) cards.set(id, card);
  const laid: ElkNode = {
    id: "root",
    layoutOptions: LAYOUT,
    children: [...top.nodes, ...ends.map(([id, card]) => ({ id, width: card.w, height: card.h }))],
    edges: edges.map(([from, to], i): ElkExtendedEdge => ({ id: `e${i}`, sources: [from], targets: [to] })),
  };
  // 名前の箱の図: work を持つ箱と、その間の線だけ
  const small: ElkNode = {
    id: "root",
    layoutOptions: COMPACT_LAYOUT,
    children: [...works.keys()].map((id) => ({ id, width: nameBox(id).w, height: nameBox(id).h })),
    edges: (laid.edges ?? []).filter((e) => works.has(e.sources[0] ?? "") && works.has(e.targets[0] ?? "")).map(({ id, sources, targets }) => ({ id, sources, targets })), // 別の物にする（配置の道具は、渡した線に道筋を書き込む）
  };
  return { cards, frames, steps, laid, small, works };
}

// 配置の道具が返した図の、箱と枠の位置（根からの位置）と、線の折れ目。位置は、親の箱からの相対で返るので、根からの位置に直す。線の位置は、線を置いた箱（container）からの相対で返る。
function flatten(graph: ElkNode, workflow: string): { at: Map<string, Spot>; edges: Edge[] } {
  const root = { x: 0, y: 0 };
  const origin = new Map<string, Point>([["root", root]]);
  const at = new Map<string, Spot>();
  const walk = (node: ElkNode, from: Point) => {
    for (const child of node.children ?? []) {
      const p = { x: from.x + (child.x ?? 0), y: from.y + (child.y ?? 0) };
      origin.set(child.id, p);
      at.set(child.id, { id: child.id, x: p.x, y: p.y, w: child.width ?? 0, h: child.height ?? 0 });
      walk(child, p);
    }
  };
  walk(graph, root);
  const edges = (graph.edges ?? []).flatMap((edge) => {
    const container = edge.container ?? "root"; // container が無い線は、根に置いた線
    const base = origin.get(container);
    if (base === undefined) throw new Error(`${workflow}: 線 ${edge.id} を置いた箱 ${container} の位置が無い`);
    const shift = (p: Point) => ({ x: p.x + base.x, y: p.y + base.y });
    return (edge.sections ?? []).map((s) => ({ from: edge.sources[0] ?? "", to: edge.targets[0] ?? "", points: [s.startPoint, ...(s.bendPoints ?? []), s.endPoint].map(shift) }));
  });
  return { at, edges };
}

// repo のワークフロー 1 本を、箱と線と位置に組む。カードの中身と大きさを決め、位置と線の道筋は配置の道具に任せる。
// 配置の道具（elkjs）は dev/ に入る開発用の道具なので、ここで初めて読む（使う人の手元で動く物は、組んだ位置の控えを読む load を使う）。
export async function build(repo: string, workflow: string): Promise<Figure> {
  const { cards, frames, steps, laid, small, works } = compose(repo, workflow);
  const { default: ELK } = await import("../../dev/node_modules/elkjs/lib/elk.bundled.js");
  // 配置は 2 度呼ぶ。1 度めで段を知り、同じ段のステップのカードの高さを、その段でいちばん高い物に揃えてから、もう 1 度呼ぶ（段の中で、上端と AI の箱が揃う）。
  // 同じ段かは、縦の真ん中の位置で見る（配置の道具は、段の中の箱を、縦の真ん中で揃えて置く）。親の枠が違う物は、別の段にする。
  const first = await new ELK().layout(structuredClone(laid));
  const middle = new Map<string, string>();
  const locate = (node: ElkNode) => {
    for (const child of node.children ?? []) {
      middle.set(child.id, `${node.id} ${Math.round((child.y ?? 0) + (child.height ?? 0) / 2)}`);
      locate(child);
    }
  };
  locate(first);
  const rows = Map.groupBy(steps, (box) => middle.get(box.id) ?? box.id);
  for (const row of rows.values()) {
    const tall = Math.max(...row.map((box) => box.height ?? 0));
    for (const box of row) box.height = tall;
  }
  const graph = await new ELK().layout(laid);
  const { at, edges } = flatten(graph, workflow);
  const shapes: Frame[] = [];
  const boxes: Box[] = [];
  for (const [id, { x, y, w, h }] of at) {
    const called = frames.get(id);
    if (called !== undefined) shapes.push({ id, workflow: called, x, y, w, h });
    else {
      const card = cards.get(id);
      if (card === undefined) throw new Error(`${workflow}: ${id} のカードが無い`);
      boxes.push({ id, x, y, h, card, work: works.get(id) });
    }
  }
  // 名前の箱の図
  const placed = await new ELK().layout(small);
  const compact = flatten(placed, workflow);
  return {
    workflow,
    w: graph.width ?? 0,
    h: graph.height ?? 0,
    frames: shapes,
    boxes,
    edges,
    compact: { w: placed.width ?? 0, h: placed.height ?? 0, boxes: [...compact.at.values()], edges: compact.edges },
  };
}

// 組んだ位置の控え（docs/flows/<名前>.json）。組んだ図から、カードの中身を除き、箱の幅を足した物。fix が書き、check が作り直して比べる。
// 置く訳: 配置の道具は dev/ にしか無く、プラグインで入れただけの環境（dev/ の bun install をしていない）では組めない。図の上に重ねて描く物のうち、配置の道具の無い所で動く物は、位置をここから読む。
// 外す条件: 図を使う所でも配置の道具が動くようになったとき（配置の道具を dev/ の外で入れる決定をしたときなど）か、控えから位置を読む物が無くなったとき。
export type Placed = Omit<Figure, "boxes"> & { boxes: Spot[] };
// 組んだ図から、箱のカードの中身を除き、幅を足す（控えと、図の上に重ねる物に渡す形）。
export const toPlaced = (figure: Figure): Placed => ({ ...figure, boxes: figure.boxes.map(({ id, x, y, h, card }) => ({ id, x, y, w: card.w, h })), compact: figure.compact });
const placed = (figure: Figure): string => `${JSON.stringify(toPlaced(figure), null, 2)}\n`;

// repo のワークフロー 1 本を、組んだ位置の控えから組む。カードは YAML から作り、位置は控えから引く（配置の道具を使わない）。
// 控えは、YAML から組む物と 1 対 1 で合うときだけ使う（箱の id が重なりなく同じ、幅が同じで高さが下回らない、呼んだワークフローの枠が同じ、線が数も含めて同じ。名前の箱の図も、箱の id と大きさと線が同じ）。合わなければ止める。
// 読むのは配置の道具の無い所（使う人の手元）なので、止める文は英語にする。YAML から組めないとき（図にしていないキーなど）も、組む所の日本語の文を、英語の文で包んで止める。
export function load(repo: string, workflow: string): Figure {
  let composed: ReturnType<typeof compose>;
  try {
    composed = compose(repo, workflow);
  } catch (error) {
    throw new Error(
      `the flow figure of ${workflow} cannot be built from its current definition: the definition uses something the figure does not draw yet, or it is broken (bun run --cwd dev check in arsenal names the cause)`,
      { cause: error },
    );
  }
  const { cards, frames, laid, small, works } = composed;
  const file = `${FLOWS}/${workflow}.json`;
  const stale = `${file} does not match the workflow definition; regenerate it with bun run --cwd dev fix`;
  if (!existsSync(join(repo, file))) throw new Error(`${file} is missing; generate it with bun run --cwd dev fix`);
  let stored: Placed;
  try {
    stored = JSON.parse(readFileSync(join(repo, file), "utf8")) as Placed;
  } catch {
    throw new Error(stale);
  }
  // 箱、枠、線を、並べ替えてつないだ字で比べる（YAML から組む側の箱と枠の id は重ならないので、控えの側の重なりも、ここで違いになる）
  const key = (xs: Iterable<string>) => [...xs].sort().join("\n");
  const lines = (edges: { from: string; to: string }[]) => key(edges.map((e) => `${e.from} ${e.to}`));
  const wanted = (graph: ElkNode) => (graph.edges ?? []).map((e) => ({ from: e.sources[0] ?? "", to: e.targets[0] ?? "" }));
  const compact = stored.compact as Compact | undefined;
  if (
    compact === undefined ||
    key(compact.boxes.map((b) => `${b.id} ${b.w} ${b.h}`)) !== key((small.children ?? []).map((b) => `${b.id} ${b.width} ${b.height}`)) ||
    lines(compact.edges) !== lines(wanted(small)) ||
    key(stored.boxes.map((b) => b.id)) !== key(cards.keys()) ||
    key(stored.frames.map((f) => `${f.id} ${f.workflow}`)) !== key([...frames].map(([id, called]) => `${id} ${called}`)) ||
    lines(stored.edges) !== lines(wanted(laid))
  )
    throw new Error(stale);
  const boxes = stored.boxes.map(({ id, x, y, w, h }) => {
    const card = cards.get(id);
    if (card === undefined || card.w !== w || h < card.h) throw new Error(stale);
    return { id, x, y, h, card, work: works.get(id) };
  });
  return { workflow: stored.workflow, w: stored.w, h: stored.h, frames: stored.frames, boxes, edges: stored.edges, compact };
}

// 図の本体（枠、線、カード）の字。位置は Figure の値のまま描く。
// SVG 版は静的な図なので、カードを押せる形と、載せた箱の線を濃くするための目印（箱の data-node、線の class と data-from・data-to）を付けるのは、HTML 版（linked）だけ。
// data-node は、箱の id（ページの中のスクリプトが、載せた箱の線を探すのに使う）。カードを包む a の href は、押すと開く文の名前。
function body(figure: Figure, linked: boolean): string {
  // カードを、見た目の順（上の段から、段の中は左から）に並べる。Tab で選ぶ順と、開いた文から隣へ移る順になる。上端が 40 より近い物は、同じ段と見る。
  const boxes = [...figure.boxes].sort((a, b) => (Math.abs(a.y - b.y) > 40 ? a.y - b.y : a.x - b.x));
  const mark = (id: string, svg: string) => (linked ? `<g data-node="${esc(id)}">${svg}</g>` : svg);
  return [
    ...figure.frames.map((f) => mark(f.id, frame(f.x, f.y, f.w, f.h, f.id, f.workflow))),
    ...figure.edges.map(
      (line) =>
        `<path d="${path(line.points)}"${linked ? ` class="edge" data-from="${esc(line.from)}" data-to="${esc(line.to)}"` : ""} fill="none" stroke="#cbd5e1" stroke-width="1.25" marker-end="url(#ar)"/>`,
    ),
    ...boxes.map((box) => {
      const svg = mark(box.id, box.card.draw(box.x, box.y, box.h));
      return linked && box.card.dialog !== undefined ? `<a href="#${box.card.dialog.id}">${svg}</a>` : svg;
    }),
  ].join("\n");
}
const title = (workflow: string) => `<title>${esc(`${workflow} の流れの図（engine/figure/figure.ts が YAML から作る。手で直さない）`)}</title>`;
// 図の本体だけの SVG。見出しを付けず、周りに PAD の余白を取る。座標は Figure の値のまま（余白は viewBox でずらす）。
const plate = (figure: Figure, defs: string, inner: string) => {
  const [sw, sh] = [figure.w + PAD * 2, figure.h + PAD * 2];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sw}" height="${sh}" viewBox="${-PAD} ${-PAD} ${sw} ${sh}" font-family="${FONT}">\n${title(figure.workflow)}\n<defs>${DEFS}${defs}</defs>\n${inner}\n</svg>`;
};

// 組んだ図を、SVG と HTML の字にする。
// 図の本体（枠、線、カード）は 1 度だけ描き、SVG 版は見出しと地の色を足して包み、HTML 版は本体だけを入れて、見出しは HTML で出す。
export function draw(figure: Figure): { svg: string; html: string } {
  const { workflow } = figure;

  // SVG 版: 見出しと地の色を足し、本体を見出しの下の、横の真ん中に置く。
  const w = Math.max(figure.w + PAD * 2, width(workflow, 26) + PAD * 2);
  const h = figure.h + HEAD + PAD;
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${FONT}">`,
    title(workflow),
    `<defs>${DEFS}</defs>`,
    `<rect width="100%" height="100%" fill="${INK.bg}"/>`,
    text(PAD, 34, "WORKFLOW", `font-size="10.5" font-weight="700" letter-spacing="2.5" fill="${INK.accent}"`),
    text(PAD, 64, workflow, `font-size="26" font-weight="800" letter-spacing="-0.5" fill="${INK.strong}"`),
    `<g transform="translate(${(w - figure.w) / 2},${HEAD})">`,
    body(figure, false),
    "</g>",
    "</svg>",
    "",
  ].join("\n");

  // HTML 版: 本体だけの SVG を入れ、見出しと操作の帯は HTML で出す。
  const stageSvg = plate(figure, LIT, body(figure, true));
  const dialogs = figure.boxes.flatMap((box) => (box.card.dialog === undefined ? [] : [box.card.dialog.html])); // 開く文は、YAML に書いた順
  const html = [
    "<!doctype html>",
    '<html lang="ja">',
    `<head><meta charset="utf-8"><title>${esc(workflow)} の流れの図</title>`,
    `<style>${CSS}</style></head>`,
    "<body>",
    `<!-- ${FLOWS}/${workflow}.html は、engine/figure/figure.ts が YAML から作る。手で直さない。 -->`,
    `<header class="top"><div><p>WORKFLOW</p><h1>${esc(workflow)}</h1></div></header>`,
    `<main id="stage">\n${stageSvg}\n</main>`,
    '<div class="zoom" title="つかむかホイールで動かす · Ctrl か ⌘ とホイールで拡大と縮小"><button type="button" class="z" data-zoom="out" aria-label="縮小">−</button><button type="button" class="z" data-zoom="fit">全体</button><button type="button" class="z" data-zoom="one" title="100% に戻す">100%</button><button type="button" class="z" data-zoom="in" aria-label="拡大">＋</button><span>カードを押すと、AI に渡る文が開く</span></div>',
    ...dialogs,
    `<script>${VIEWER}</script>`,
    "</body>",
    "</html>",
    "",
  ].join("\n");
  return { svg, html };
}

// 図を作り直す。check なら書かずに比べ、違う図の、根からのパスを返す（無い図、古い図、ワークフローの無い図）。
export async function figures(repo: string, check: boolean): Promise<string[]> {
  const workflows = readdirSync(join(repo, PLACE.workflow)).flatMap((file) => file.match(NAME)?.[1] ?? []);
  const want = new Map<string, string>();
  for (const name of workflows) {
    const figure = await build(repo, name);
    const { svg, html } = draw(figure);
    want.set(`${FLOWS}/${name}.svg`, svg).set(`${FLOWS}/${name}.html`, html).set(`${FLOWS}/${name}.json`, placed(figure));
  }
  const have = existsSync(join(repo, FLOWS))
    ? readdirSync(join(repo, FLOWS))
        .filter((file) => /\.(svg|html|json)$/.test(file)) // OS やエディターが作るファイル（.DS_Store など）は見ない
        .map((file) => `${FLOWS}/${file}`)
    : [];
  const stale = [...new Set([...want.keys(), ...have])].filter((file) => !existsSync(join(repo, file)) || readFileSync(join(repo, file), "utf8") !== want.get(file)).sort();
  if (!check) {
    mkdirSync(join(repo, FLOWS), { recursive: true });
    for (const file of stale) {
      const body = want.get(file);
      if (body === undefined) rmSync(join(repo, file));
      else writeFileSync(join(repo, file), body);
    }
  }
  return stale;
}

if (import.meta.main) {
  const check = process.argv.includes("--check");
  const stale = await figures(join(import.meta.dir, "../.."), check);
  // elkjs は、読み込んだときに、ワーカーの中だと見なして全体の onmessage に受け口を置き、Bun はそれが在ると終わらない。外して、自然に終わらせる。
  globalThis.onmessage = null;
  if (check && stale.length > 0) {
    console.error(`${stale.join(", ")}: error[figure-matches-yaml]: 流れの図が、ワークフローの YAML（取り込んだステップ、部品、aliases.yaml を含む）と合わない。理由: 古い図は、流れを誤って見せる。`);
    console.error(" = 直し方: bun run --cwd dev fix で作り直し、図を commit する。図は手で直さない。");
    process.exitCode = 1;
  } else for (const file of stale) console.log(`書いた: ${file}`);
}
