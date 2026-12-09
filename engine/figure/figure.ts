// 流れの図。ワークフローごとに、段をカード、depends_on を線にした図を、YAML から作る（docs/flows/<名前>.svg と <名前>.html）。
// SVG は PR の画面で見る物。HTML は同じ SVG に、ステップごとの、AI に渡る文（組み立てた結果）を足した 1 枚で、カードを押すと図の上に重なって開く（HTML の dialog。閉じるボタンか Esc で閉じる）。
// 使い方: bun run --cwd dev fix が、作り直して書く。bun run --cwd dev check は --check を付けて呼び、書かずに比べて、違えば失敗する（Biome の check と --write の分け方と同じ）。
// 足した訳: ワークフローの YAML は、ステップを include: で取り込むので、1 枚だけ読んでも流れが分からず、オーナーが PR #48 の流れを追えなかった（issue #54）。
// 手で書いた流れの説明は、YAML が変わるたびに直す写しになるので、図は YAML から作り、写しを持たない（開発ルール 1.5）。
// ここが持つのは、描き方（色、形、並べ方）だけである。ほかの知識は、持ち主から引く: 置き場のフォルダの名前と、script: のコードの置き場は展開（engine/expand/）、
// 部品の種類の呼び方は展開の KINDS、モデルの値は aliases.yaml。AI に渡る文は、展開した形で、ステップの script: のコード（つなぐコード）を実際に動かして作る。
// 箱の位置と線の道筋は、配置の道具（ELK の layered。elkjs を dev/package.json で版を固定）に任せ、ここは計算せずに描くだけにする。見た目は、オーナーが選んだ試作を下限にした。
// 入れた日: 2026-12-09
// 外す条件: Archon が、1 本のワークフローの中の段を図にして出せるようになったら（いまの archon pack graph は、ワークフロー同士のつながりだけを出す）。
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ELK from "../../dev/node_modules/elkjs/lib/elk.bundled.js";
import type { ElkExtendedEdge, ElkNode } from "../../dev/node_modules/elkjs/lib/elk-api";
import { expand, KINDS, NAME, PLACE, SCRIPTS } from "../expand/expand";

export const FLOWS = "docs/flows"; // 図の置き場。中身は全部ここで作るので、ワークフローの無い図は消す

type Node = Record<string, unknown> & { id: string; depends_on?: string[] };
type Doc = { inputs?: Record<string, unknown>; returns: string; nodes: Node[] };
type Card = { w: number; h: number; draw: (x: number, y: number) => string; dialog?: string; kind?: "step" | "script" }; // dialog は、HTML 版でカードを押すと開く中身
type Point = { x: number; y: number };
type Aliases = Record<string, Record<string, string>>;
// ワークフローのノードで、図にするキー（と、図にしないと決めたキー）。ほかのキー（when:、loop_group: など）が来たら、黙って落とさずに止め、ここを広げる。
const KNOWN = new Set(["id", "depends_on", "include", "script", "workflow", "runtime", "with", "output_format"]);

// ---- 描き方 ----
const COLOR: Record<keyof typeof KINDS, string> = { personas: "#8b5cf6", knowledge: "#0ea5e9", policies: "#10b981", instructions: "#f59e0b", "runtime-notes": "#64748b" };
// 色の決まり。図と HTML で同じ物を使う。
const INK = { strong: "#0f172a", body: "#334155", muted: "#64748b", faint: "#94a3b8", line: "#e2e8f0", soft: "#f1f5f9", accent: "#4f46e5" };
const FONT = "Inter,'Noto Sans JP','Hiragino Sans',system-ui,sans-serif";
const esc = (body: string) => body.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const width = (body: string, px: number) => [...body].reduce((sum, c) => sum + (c.charCodeAt(0) > 255 ? px : px * 0.6), 0); // 字の幅の見積もり（全角は 1 字、半角は 0.6 字）
const text = (x: number, y: number, body: string, attrs: string) => `<text x="${x}" y="${y}" ${attrs}>${esc(body)}</text>`;
const anchor = (id: string) => esc(`step-${id}`); // HTML 版で、カードと、開く文をつなぐ名前。id の字をそのまま使う（/ を替えると、別の id と重なりうる）
const HEAD = 92; // 図の頭の見出しの高さ
const FRAME = { top: 48, side: 18 }; // 呼んだワークフローの枠の、見出しと余白
const card = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#fff" stroke="${INK.line}" filter="url(#lift)"/>`;
const chip = (x: number, y: number, label: string, fill: string, color: string, px = 10) => {
  const w = width(label, px) + 14;
  return {
    w,
    svg: `<rect x="${x}" y="${y}" width="${w}" height="18" rx="6" fill="${fill}"/>${text(x + w / 2, y + 12.5, label, `text-anchor="middle" font-size="${px}" font-weight="600" fill="${color}"`)}`,
  };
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
  return { w, h: 54, draw, kind: "script" };
};
const frame = (x: number, y: number, w: number, h: number, id: string, workflow: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="#eef2ff" fill-opacity="0.6" stroke="#c7d2fe" stroke-dasharray="5 5"/>` +
  text(x + FRAME.side, y + 22, `ワークフロー ${workflow} を呼ぶ`, 'font-size="12" font-weight="700" fill="#4338ca"') +
  text(x + FRAME.side, y + 38, id, 'font-size="10.5" fill="#818cf8"');

// ステップのカード。AI のノード（prompt: を持つ物）と、その前に部品を並べるスクリプトのノードを、1 枚に描く。
// AI に渡る文は、展開した形（pack）で、そのスクリプトを Archon と同じ渡し方（PACK_DIR と、with: の値を JSON にした INPUTS_<名前>）で動かして作る。
function stepCard(id: string, step: string, doc: Doc, aliases: Aliases, pack: string): Card {
  const run = doc.nodes.find((node) => typeof node.prompt === "string") as (Node & { prompt: string; model: string; systemPrompt?: string; allowed_tools?: string[]; context?: string }) | undefined;
  const assemble = doc.nodes.find((node) => typeof node.script === "string") as (Node & { script: string; with: Record<string, string[]> }) | undefined;
  if (run === undefined || assemble === undefined) throw new Error(`${step}: AI のノードと、部品を並べるスクリプトのノードが無い`);
  const groups = Object.entries(assemble.with).map(([key, names]) => ({
    key,
    materials: names.map((name) => {
      const [kind = "", ...rest] = name.split("/");
      if (!Object.hasOwn(KINDS, kind)) throw new Error(`${step}: 部品 ${name} の種類（${kind}）が engine/expand/expand.ts の KINDS に無い`);
      return { label: KINDS[kind as keyof typeof KINDS], color: COLOR[kind as keyof typeof KINDS], name: rest.join("/") };
    }),
  }));
  const alias = aliases[run.model];
  if (alias === undefined) throw new Error(`${step}: モデルの別名 ${run.model} が aliases.yaml に無い`);
  const model = `${alias.model} · effort ${alias.effort ?? "-"}`;
  const detail = [run.model, (run.allowed_tools ?? []).join(" / "), ...(run.context === "fresh" ? ["新しい会話"] : [])].join("  ·  ");
  const rows = groups.reduce((sum, group) => sum + 1 + group.materials.length, 0);
  const w = Math.max(
    280,
    width(id, 15) + width(step, 10) + 70,
    width(model, 12) + 80,
    width(detail, 10.5) + 50,
    ...groups.flatMap((group) => group.materials.map((m) => width(m.name, 11.5) + width(m.label, 10) + 60)),
  );
  const h = 52 + rows * 24 + 64;
  const draw = (x: number, y: number) => {
    const tag = chip(0, 0, step, INK.soft, INK.muted, 10);
    const out = [
      `<a href="#${anchor(id)}">`,
      card(x, y, w, h),
      text(x + 16, y + 28, id, `font-size="15" font-weight="700" fill="${INK.strong}"`),
      chip(x + w - 14 - tag.w, y + 14, step, INK.soft, INK.muted, 10).svg,
      `<line x1="${x + 16}" y1="${y + 44}" x2="${x + w - 16}" y2="${y + 44}" stroke="${INK.soft}"/>`,
    ];
    let top = y + 52;
    for (const group of groups) {
      out.push(text(x + 16, top + 13, `${group.key.toUpperCase()}  ·  並べる順`, `font-size="9.5" font-weight="600" letter-spacing="1" fill="${INK.faint}"`));
      top += 24;
      for (const m of group.materials) {
        const badge = chip(x + 16, top, m.label, `${m.color}1f`, m.color, 10);
        out.push(badge.svg, text(x + 24 + badge.w, top + 13, m.name, `font-size="11.5" fill="${INK.body}"`));
        top += 24;
      }
    }
    top += 6;
    out.push(`<rect x="${x + 12}" y="${top}" width="${w - 24}" height="44" rx="10" fill="#f5f3ff" stroke="#ede9fe"/>`);
    out.push(chip(x + 22, top + 8, "AI", "#7c3aed", "#fff", 9.5).svg);
    out.push(text(x + 52, top + 20.5, model, 'font-size="12" font-weight="700" fill="#4c1d95"'));
    out.push(text(x + 22, top + 37, detail, 'font-size="10.5" fill="#7c3aed"'), "</a>");
    return out.join("");
  };
  // AI に渡る文。スクリプトの出力（$<id>.output.<欄>）は、動かした結果で埋める。ほかの $ の記号は、動かすときに入る値なので、置き札にする。
  const env = Object.fromEntries(Object.entries(assemble.with).map(([key, value]) => [`INPUTS_${key.toUpperCase()}`, JSON.stringify(value)]));
  const child = Bun.spawnSync([process.execPath, join(pack, SCRIPTS, `${assemble.script}.ts`)], { env: { ...process.env, ...env, PACK_DIR: pack } });
  if (child.exitCode !== 0) throw new Error(`${step}: ${assemble.script} が失敗した: ${child.stderr.toString()}`);
  const output = JSON.parse(child.stdout.toString()) as Record<string, string>;
  const fill = (template: string) =>
    template
      .split(/(\$[A-Za-z_][\w-]*(?:\.[\w-]+)*)/)
      .map((part, i) => {
        if (i % 2 === 0) return esc(part);
        const from = `$${assemble.id}.output.`;
        if (!part.startsWith(from)) return `<mark title="動かすときに入る値">${esc(part)}</mark>`;
        const field = part.slice(from.length);
        const value = output[field];
        if (value === undefined) throw new Error(`${step}: ${part} の欄 ${field} を、${assemble.script} が返さない`); // 壊れた配線を、置き札で正しそうに見せない
        return esc(value);
      })
      .join("");
  const shown = [...(run.systemPrompt === undefined ? [] : [["systemPrompt", run.systemPrompt]]), ["prompt", run.prompt]] as [string, string][];
  const body = shown.map(([key, template]) => `<h3>${key}</h3>\n<pre>${fill(template)}</pre>`).join("\n");
  const head = `<header><h2>${esc(id)}<small>${esc(step)}</small></h2><form method="dialog"><button type="submit" class="close" aria-label="閉じる">×</button></form></header>`;
  return { w, h, draw, kind: "step", dialog: `<dialog id="${anchor(id)}">\n${head}\n<section>\n<p class="legend"><mark>$…</mark> の印は、動かすときに入る値</p>\n${body}\n</section>\n</dialog>` };
}

// HTML 版の、ページの中のスクリプト。題名と下の帯は画面に固定で、動くのは図だけ。図をつかむかホイールで動かす、Ctrl 付きのホイールと下のボタンで拡大と縮小をする、開いたときは全体が入る大きさにする、カードを押すと文を開く。
// つかんで動かした直後の押しは、カードを開かない。
const VIEWER = `
const stage = document.getElementById("stage"), svg = stage.querySelector("svg");
const W = svg.width.baseVal.value, H = svg.height.baseVal.value;
let k = 1, x = 0, y = 0, moved = false, from = null;
const put = () => { svg.style.transform = \`translate(\${x}px,\${y}px) scale(\${k})\`; };
const zoom = (to, cx, cy) => { const n = Math.min(4, Math.max(0.1, to)); x = cx - (cx - x) * n / k; y = cy - (cy - y) * n / k; k = n; put(); };
// 図の頭（HEAD の高さ）は、固定の見出しが代わりに出すので、その下から下の帯の上までに、残りを収める。
const HEAD = ${HEAD}, BAR = 76;
const fit = (max) => { const top = document.querySelector(".top").offsetHeight, room = stage.clientHeight - top - BAR, body = H - HEAD; k = Math.min(max, stage.clientWidth / W, room / body); x = (stage.clientWidth - W * k) / 2; y = top + Math.max(0, (room - body * k) / 2) - HEAD * k; put(); };
// ホイールとトラックパッドの 2 本指は、図を動かす。Ctrl か Cmd を押しながら（トラックパッドのつまむ動きも、Ctrl 付きで届く）は、カーソルの所を中心に拡大と縮小をする。図を描く道具の定番の割り当て。
stage.addEventListener("wheel", (e) => { e.preventDefault(); if (e.ctrlKey || e.metaKey) zoom(k * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY); else { x -= e.deltaX; y -= e.deltaY; put(); } }, { passive: false });
stage.addEventListener("pointerdown", (e) => { from = { x: e.clientX - x, y: e.clientY - y, sx: e.clientX, sy: e.clientY }; moved = false; });
addEventListener("pointermove", (e) => { if (!from) return; if (Math.abs(e.clientX - from.sx) + Math.abs(e.clientY - from.sy) > 4) { moved = true; stage.classList.add("drag"); } if (moved) { x = e.clientX - from.x; y = e.clientY - from.y; put(); } });
addEventListener("pointerup", () => { from = null; stage.classList.remove("drag"); });
const center = () => [stage.clientWidth / 2, stage.clientHeight / 2];
const act = { in: () => zoom(k * 1.25, ...center()), out: () => zoom(k / 1.25, ...center()), fit: () => fit(4), one: () => zoom(1, ...center()) };
for (const b of document.querySelectorAll("[data-zoom]")) b.addEventListener("click", () => act[b.dataset.zoom]());
for (const a of svg.querySelectorAll("a")) a.addEventListener("click", (e) => { e.preventDefault(); if (moved) return; const d = document.getElementById(a.getAttribute("href").slice(1)); if (d instanceof HTMLDialogElement) d.showModal(); });
addEventListener("resize", () => fit(1));
fit(1);
`;

// 線の折れ目を丸める。
function path(points: Point[]): string {
  const r = 8;
  return points
    .map((p, i) => {
      const prev = points[i - 1];
      const next = points[i + 1];
      if (prev === undefined) return `M${p.x} ${p.y}`;
      if (next === undefined) return `L${p.x} ${p.y}`;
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

// repo のワークフロー 1 本を、SVG と HTML の字にする。pack は、展開した形（script: のコードを動かすため）。
export async function render(repo: string, workflow: string, pack: string): Promise<{ svg: string; html: string }> {
  const read = (file: string) => Bun.YAML.parse(readFileSync(join(repo, file), "utf8")) as Doc;
  const aliases = (Bun.YAML.parse(readFileSync(join(repo, "aliases.yaml"), "utf8")) as { aliases: Aliases }).aliases;
  const cards = new Map<string, Card>();
  const frames = new Map<string, string>(); // 枠の id と、呼んだワークフローの名前
  const edges: [string, string][] = [];
  // 1 本のワークフローの段を足し、入口の段と、親へ返す段（returns）を返す。呼んだワークフローは、枠の中に同じく足す。
  const add = (name: string, prefix: string, calling: string[]): { nodes: ElkNode[]; entries: string[]; exit: string } => {
    if (calling.includes(name)) throw new Error(`${[...calling, name].join(" → ")}: ワークフローの呼び出しが輪になっている`);
    const file = `${PLACE.workflow}/${name}.yaml`;
    if (!existsSync(join(repo, file))) throw new Error(`${calling.at(-1)}: 呼んだワークフロー ${name}（${file}）が無い`);
    const doc = read(file);
    const nodes: ElkNode[] = [];
    const ends: Record<string, { entry: string; exit: string }> = {};
    for (const node of doc.nodes) {
      const id = `${prefix}${node.id}`;
      const unknown = Object.keys(node).filter((key) => !KNOWN.has(key));
      if (unknown.length > 0) throw new Error(`${name} の ${node.id}: 図にしていないキー（${unknown.join(", ")}）。engine/figure/figure.ts を広げる`);
      if (typeof node.workflow === "string") {
        const inner = add(node.workflow, `${id}/`, [...calling, name]);
        frames.set(id, node.workflow);
        nodes.push({ id, children: inner.nodes, layoutOptions: { "elk.padding": `[top=${FRAME.top},left=${FRAME.side},bottom=${FRAME.side},right=${FRAME.side}]` } });
        ends[node.id] = { entry: id, exit: inner.exit }; // 親から読めるのは、呼んだワークフローの returns だけなので、線はそこから出す
        continue;
      }
      let card: Card;
      if (typeof node.include === "string") card = stepCard(id, node.include, read(`${PLACE.step}/${node.include}.yaml`), aliases, pack);
      else if (typeof node.script === "string") card = scriptCard(id, node.script);
      else throw new Error(`${name} の ${node.id}: 図にしていない種類のノード。engine/figure/figure.ts を広げる`);
      cards.set(id, card);
      nodes.push({ id, width: card.w, height: card.h });
      ends[node.id] = { entry: id, exit: id };
    }
    const end = (from: string, of: string) => {
      const found = ends[from];
      if (found === undefined) throw new Error(`${name}: ${of} の ${from} が無い`);
      return found;
    };
    for (const node of doc.nodes) for (const from of node.depends_on ?? []) edges.push([end(from, "depends_on").exit, end(node.id, "id").entry]);
    const entries = doc.nodes.filter((node) => (node.depends_on ?? []).length === 0).map((node) => end(node.id, "id").entry);
    return { nodes, entries, exit: end(doc.returns, "returns").exit };
  };
  const doc = read(`${PLACE.workflow}/${workflow}.yaml`);
  const top = add(workflow, "", []);
  cards.set("(入力)", pill(["入力", ...Object.keys(doc.inputs ?? {})].join("  ")));
  cards.set("(返す)", pill(`返す  ${doc.returns}`));
  for (const entry of top.entries) edges.push(["(入力)", entry]);
  edges.push([top.exit, "(返す)"]);
  const sized = (id: string): ElkNode => ({ id, width: cards.get(id)?.w, height: cards.get(id)?.h });
  const input: ElkNode = {
    id: "root",
    layoutOptions: LAYOUT,
    children: [sized("(入力)"), ...top.nodes, sized("(返す)")],
    edges: edges.map(([from, to], i): ElkExtendedEdge => ({ id: `e${i}`, sources: [from], targets: [to] })),
  };
  const graph = await new ELK().layout(input);
  // 位置は、親の箱からの相対で返る。根からの位置に直して描く。線の位置は、線を置いた箱（container）からの相対で返る。
  const count = (kind: Card["kind"]) => [...cards.values()].filter((card) => card.kind === kind).length;
  const stats = [`ステップ ${count("step")}`, `スクリプト ${count("script")}`, ...(frames.size > 0 ? [`呼ぶワークフロー ${frames.size}`] : [])];
  const statsWidth = stats.reduce((sum, label) => sum + width(label, 11) + 22, 0);
  const w = Math.max((graph.width ?? 0) + 56, width(workflow, 26) + statsWidth + 96);
  const [dx, dy] = [(w - (graph.width ?? 0)) / 2, HEAD]; // 図は横の真ん中に置き、見出しの分だけ下げる
  const origin = new Map<string, Point>([["root", { x: dx, y: dy }]]);
  const shapes: string[] = [];
  const boxes: string[] = [];
  const walk = (node: ElkNode, at: Point) => {
    for (const child of node.children ?? []) {
      const p = { x: at.x + (child.x ?? 0), y: at.y + (child.y ?? 0) };
      origin.set(child.id, p);
      const called = frames.get(child.id);
      if (called !== undefined) shapes.push(frame(p.x, p.y, child.width ?? 0, child.height ?? 0, child.id, called));
      else {
        const card = cards.get(child.id);
        if (card === undefined) throw new Error(`${workflow}: ${child.id} のカードが無い`);
        boxes.push(card.draw(p.x, p.y));
      }
      walk(child, p);
    }
  };
  walk(graph, { x: dx, y: dy });
  const lines = (graph.edges ?? []).flatMap((edge) => {
    const container = (edge as ElkExtendedEdge & { container?: string }).container ?? "root"; // container が無い線は、根に置いた線
    const at = origin.get(container);
    if (at === undefined) throw new Error(`${workflow}: 線 ${edge.id} を置いた箱 ${container} の位置が無い`);
    const shift = (p: Point) => ({ x: p.x + at.x, y: p.y + at.y });
    return (edge.sections ?? []).map(
      (s) => `<path d="${path([s.startPoint, ...(s.bendPoints ?? []), s.endPoint].map(shift))}" fill="none" stroke="#cbd5e1" stroke-width="1.5" marker-end="url(#ar)"/>`,
    );
  });
  const h = (graph.height ?? 0) + HEAD + 40;
  let right = w - 28;
  const badges = [...stats].reverse().map((label) => {
    const bw = width(label, 11) + 16;
    right -= bw;
    const out = `<rect x="${right}" y="34" width="${bw}" height="24" rx="12" fill="#fff" stroke="${INK.line}"/>${text(right + bw / 2, 50, label, `text-anchor="middle" font-size="11" font-weight="500" fill="${INK.body}"`)}`;
    right -= 6;
    return out;
  });
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${FONT}">`,
    `<title>${esc(`${workflow} の流れの図（engine/figure/figure.ts が YAML から作る。手で直さない）`)}</title>`,
    "<defs>",
    `<marker id="ar" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0.5 L7,4 L0,7.5 z" fill="${INK.faint}"/></marker>`,
    `<pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="${INK.line}"/></pattern>`,
    '<filter id="lift" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.07"/></filter>',
    "</defs>",
    '<rect class="bg" width="100%" height="100%" fill="#f8fafc"/>',
    '<rect class="bg" width="100%" height="100%" fill="url(#dots)"/>',
    '<g class="head">',
    text(28, 34, "WORKFLOW", `font-size="10.5" font-weight="700" letter-spacing="2.5" fill="${INK.accent}"`),
    text(28, 64, workflow, `font-size="26" font-weight="800" letter-spacing="-0.5" fill="${INK.strong}"`),
    ...badges,
    "</g>",
    ...shapes,
    ...lines,
    ...boxes,
    "</svg>",
    "",
  ].join("\n");
  const dialogs = [...cards.values()].flatMap((card) => (card.dialog === undefined ? [] : [card.dialog]));
  const html = [
    "<!doctype html>",
    '<html lang="ja">',
    `<head><meta charset="utf-8"><title>${esc(workflow)} の流れの図</title>`,
    `<style>body{font-family:${FONT};margin:0;background:#f8fafc;color:${INK.strong}}html,body{height:100%;overflow:hidden}#stage{position:fixed;inset:0;overflow:hidden;cursor:grab;touch-action:none;background:radial-gradient(${INK.line} 1px,transparent 1.5px) 0 0/20px 20px #f8fafc}#stage .bg,#stage .head{display:none}` +
      `.top{position:fixed;z-index:1;left:0;right:0;top:0;display:flex;align-items:flex-end;justify-content:space-between;gap:16px;padding:18px 28px 14px;background:#f8fafcd9;backdrop-filter:blur(8px);border-bottom:1px solid ${INK.line}}` +
      `.top p{margin:0;font-size:10.5px;font-weight:700;letter-spacing:2.5px;color:${INK.accent}}.top h1{margin:2px 0 0;font-size:26px;font-weight:800;letter-spacing:-.5px}` +
      `.top ul{display:flex;gap:6px;margin:0 0 4px;padding:0;list-style:none}.top li{padding:4px 10px;font-size:11px;font-weight:500;color:${INK.body};background:#fff;border:1px solid ${INK.line};border-radius:999px}#stage.drag{cursor:grabbing}#stage svg{position:absolute;left:0;top:0;transform-origin:0 0}` +
      `.zoom{position:fixed;z-index:1;left:50%;bottom:20px;transform:translateX(-50%);display:flex;align-items:center;gap:4px;padding:4px;white-space:nowrap;background:#ffffffeb;backdrop-filter:blur(8px);border:1px solid ${INK.line};border-radius:999px;box-shadow:0 8px 24px #0f172a1f}` +
      `.zoom span{padding:0 14px 0 12px;margin-left:4px;border-left:1px solid ${INK.line};color:${INK.muted};font-size:12px}.legend{margin:14px 0 0;color:${INK.muted};font-size:12px}` +
      `.z{border:none;background:none;color:${INK.body};font:600 13px ${FONT};min-width:32px;height:32px;padding:0 10px;border-radius:999px;cursor:pointer}` +
      `svg a{cursor:pointer}svg a rect:first-of-type{transition:stroke .15s}svg a:hover rect:first-of-type{stroke:${INK.accent};stroke-width:1.5}` +
      `dialog{width:min(920px,92vw);max-height:86vh;padding:0;border:1px solid ${INK.line};border-radius:18px;box-shadow:0 24px 64px #0f172a40;color:${INK.strong}}` +
      `dialog::backdrop{background:#0f172a59;backdrop-filter:blur(4px)}` +
      `dialog header{position:sticky;top:0;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 22px;background:#ffffffeb;backdrop-filter:blur(8px);border-bottom:1px solid ${INK.line}}` +
      `dialog header h2{margin:0;font-size:17px;font-weight:700}dialog header small{margin-left:10px;padding:2px 8px;border-radius:6px;background:${INK.soft};color:${INK.muted};font-size:12px;font-weight:600}` +
      `.close{border:none;background:${INK.soft};color:${INK.muted};font-size:16px;width:32px;height:32px;border-radius:50%;cursor:pointer}.z:hover{background:${INK.soft}}.close:hover{background:${INK.line};color:${INK.strong}}` +
      `dialog section{padding:6px 22px 22px}dialog h3{font-size:11px;font-weight:700;letter-spacing:.5px;color:${INK.faint};margin:20px 0 8px}` +
      `pre{margin:0;white-space:pre-wrap;font:13px/1.7 ui-monospace,'SF Mono',Menlo,monospace;color:${INK.body};background:#f8fafc;padding:16px 18px;border-radius:12px;border:1px solid ${INK.line}}` +
      `mark{background:#fef3c7;color:#92400e;border-radius:5px;padding:1px 5px}</style></head>`,
    "<body>",
    `<!-- ${FLOWS}/${workflow}.html は、engine/figure/figure.ts が YAML から作る。手で直さない。 -->`,
    `<header class="top"><div><p>WORKFLOW</p><h1>${esc(workflow)}</h1></div><ul>${stats.map((label) => `<li>${esc(label)}</li>`).join("")}</ul></header>`,
    `<main id="stage">\n${svg}</main>`,
    '<div class="zoom"><button type="button" class="z" data-zoom="out" aria-label="縮小">−</button><button type="button" class="z" data-zoom="fit">全体</button><button type="button" class="z" data-zoom="one">100%</button><button type="button" class="z" data-zoom="in" aria-label="拡大">＋</button><span>カードを押すと、AI に渡る文が開く</span></div>',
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
  const tmp = mkdtempSync(join(tmpdir(), "arsenal-figure-"));
  const want = new Map<string, string>();
  try {
    const pack = expand(repo, tmp);
    for (const name of workflows) {
      const { svg, html } = await render(repo, name, pack);
      want.set(`${FLOWS}/${name}.svg`, svg).set(`${FLOWS}/${name}.html`, html);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  const have = existsSync(join(repo, FLOWS))
    ? readdirSync(join(repo, FLOWS))
        .filter((file) => /\.(svg|html)$/.test(file)) // OS やエディターが作るファイル（.DS_Store など）は見ない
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
  if (check && stale.length > 0) {
    console.error(`${stale.join(", ")}: error[figure-matches-yaml]: 流れの図が、ワークフローの YAML（取り込んだステップ、部品、aliases.yaml を含む）と合わない。理由: 古い図は、流れを誤って見せる。`);
    console.error(" = 直し方: bun run --cwd dev fix で作り直し、図を commit する。図は手で直さない。");
    process.exit(1);
  }
  for (const file of stale) console.log(`書いた: ${file}`);
  process.exit(0); // elkjs の中の疑似のワーカーが残って終わらないので、明示して終える
}
