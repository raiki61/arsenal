// 流れの図。ワークフローごとに、段をカード、depends_on を線にした図を、YAML から作る（docs/flows/<名前>.svg と <名前>.html）。
// SVG は PR の画面で見る物。HTML は同じ SVG に、ステップごとの、AI に渡る文（組み立てた結果）を足した 1 枚で、カードを押すと図の上に重なって開く（HTML の dialog。閉じるボタンか Esc で閉じる）。
// 使い方: bun run --cwd dev fix が、作り直して書く。bun run --cwd dev check は --check を付けて呼び、書かずに比べて、違えば失敗する（Biome の check と --write の分け方と同じ）。
// 足した訳: ワークフローの YAML は、ステップを include: で取り込むので、1 枚だけ読んでも流れが分からず、オーナーが PR #48 の流れを追えなかった（issue #54）。
// 手で書いた流れの説明は、YAML が変わるたびに直す写しになるので、図は YAML から作り、写しを持たない（開発ルール 1.5）。
// ここが持つのは、描き方（色、形、並べ方）だけである。ほかの知識は、持ち主から引く: 置き場のフォルダの名前と、script: のコードの置き場は展開（engine/expand/）、
// 部品の種類の呼び方は展開の KINDS、モデルの値は aliases.yaml。AI に渡る文は、展開した形で、ステップの script: のコード（つなぐコード）を実際に動かして作る。
// 箱の位置と線の道筋は、配置の道具（ELK の layered。elkjs を dev/package.json で版を固定）に任せ、ここは計算せずに描くだけにする。見た目は、オーナーが選んだ試作を下限にした。
// 外す条件: Archon が、1 本のワークフローの中の段を図にして出せるようになったら（いまの archon pack graph は、ワークフロー同士のつながりだけを出す）。
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ELK from "../../dev/node_modules/elkjs/lib/elk.bundled.js";
import type { ElkExtendedEdge, ElkNode } from "../../dev/node_modules/elkjs/lib/elk-api";
import { expand, KINDS, NAME, PLACE, SCRIPTS } from "../expand/expand";

export const FLOWS = "docs/flows"; // 図の置き場。中身は全部ここで作るので、ワークフローの無い図は消す

type Node = Record<string, unknown> & { id: string; depends_on?: string[] };
type Doc = { description?: string; inputs?: Record<string, unknown>; returns: string; nodes: Node[] };
type Card = { w: number; h: number; draw: (x: number, y: number) => string; dialog?: string }; // dialog は、HTML 版でカードを押すと開く中身
type Point = { x: number; y: number };
type Aliases = Record<string, Record<string, string>>;
// ワークフローのノードで、図にするキー（と、図にしないと決めたキー）。ほかのキー（when:、loop_group: など）が来たら、黙って落とさずに止め、ここを広げる。
const KNOWN = new Set(["id", "depends_on", "include", "script", "workflow", "runtime", "with", "output_format"]);

// ---- 描き方 ----
const COLOR: Record<keyof typeof KINDS, string> = { personas: "#7c4dff", knowledge: "#0091ea", policies: "#00a86b", instructions: "#ff6d00", "runtime-notes": "#8d6e63" };
const esc = (body: string) => body.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const width = (body: string, px: number) => [...body].reduce((sum, c) => sum + (c.charCodeAt(0) > 255 ? px : px * 0.6), 0); // 字の幅の見積もり（全角は 1 字、半角は 0.6 字）
const text = (x: number, y: number, body: string, attrs: string) => `<text x="${x}" y="${y}" ${attrs}>${esc(body)}</text>`;
const anchor = (id: string) => `step-${id.replaceAll("/", "-")}`;
const FRAME = { top: 44, side: 16 }; // 呼んだワークフローの枠の、見出しと余白

const pill = (label: string): Card => {
  const w = Math.max(90, width(label, 13) + 32);
  return {
    w,
    h: 34,
    draw: (x, y) => `<rect x="${x}" y="${y}" width="${w}" height="34" rx="17" fill="#3949ab"/>${text(x + w / 2, y + 22, label, 'text-anchor="middle" fill="#fff" font-size="13" font-weight="600"')}`,
  };
};
const scriptCard = (id: string, script: string): Card => {
  const sub = `スクリプト ${script}`;
  const w = Math.max(170, width(id, 13) + 60, width(sub, 11) + 40);
  const draw = (x: number, y: number) =>
    `<rect x="${x}" y="${y}" width="${w}" height="52" rx="10" fill="#fff" stroke="#c9d3dd"/><rect x="${x}" y="${y}" width="6" height="52" rx="3" fill="#90a4ae"/>` +
    text(x + 18, y + 22, id, 'font-size="13" font-weight="700" fill="#263238"') +
    text(x + 18, y + 40, sub, 'font-size="11" fill="#78909c"');
  return { w, h: 52, draw };
};
const frame = (x: number, y: number, w: number, h: number, id: string, workflow: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#eef1f8" stroke="#7986cb" stroke-dasharray="6 4"/>` +
  text(x + FRAME.side, y + 20, `ワークフロー ${workflow} を呼ぶ`, 'font-size="12" font-weight="700" fill="#3949ab"') +
  text(x + FRAME.side, y + 35, id, 'font-size="10.5" fill="#7986cb"');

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
  const model = `AI  ${alias.model} · effort ${alias.effort ?? "-"}`;
  const detail = [run.model, (run.allowed_tools ?? []).join(" / "), ...(run.context === "fresh" ? ["新しい会話"] : [])].join("  ·  ");
  const rows = groups.reduce((sum, group) => sum + 1 + group.materials.length, 0);
  const w = Math.max(
    280,
    width(id, 15) + width(step, 11) + 50,
    width(model, 12) + 50,
    width(detail, 10.5) + 50,
    ...groups.flatMap((group) => group.materials.map((m) => width(m.name, 11.5) + width(m.label, 10) + 60)),
  );
  const h = 48 + rows * 22 + 58;
  const draw = (x: number, y: number) => {
    const out = [
      `<a href="#${anchor(id)}">`,
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#fff" stroke="#d0d7e2"/>`,
      `<path d="M${x} ${y + 12} a12 12 0 0 1 12 -12 h${w - 24} a12 12 0 0 1 12 12 v24 h-${w} z" fill="#263238"/>`,
      text(x + 14, y + 24, id, 'font-size="15" font-weight="700" fill="#fff"'),
      text(x + w - 12, y + 24, step, 'text-anchor="end" font-size="11" fill="#b0bec5"'),
    ];
    let top = y + 48;
    for (const group of groups) {
      out.push(text(x + 14, top + 12, `部品を並べる順（${group.key}）`, 'font-size="10" fill="#90a4ae"'));
      top += 22;
      for (const m of group.materials) {
        const lw = width(m.label, 10) + 12;
        out.push(`<rect x="${x + 14}" y="${top}" width="${lw}" height="18" rx="9" fill="${m.color}"/>`);
        out.push(text(x + 14 + lw / 2, top + 13, m.label, 'text-anchor="middle" font-size="10" fill="#fff" font-weight="700"'));
        out.push(text(x + 22 + lw, top + 13, m.name, 'font-size="11.5" fill="#37474f"'));
        top += 22;
      }
    }
    top += 8;
    out.push(`<rect x="${x + 10}" y="${top}" width="${w - 20}" height="40" rx="8" fill="#fff3f0" stroke="#ffccbc"/>`);
    out.push(text(x + 22, top + 17, model, 'font-size="12" font-weight="700" fill="#d84315"'));
    out.push(text(x + 22, top + 32, detail, 'font-size="10.5" fill="#8d6e63"'), "</a>");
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
        const field = part.match(new RegExp(`^\\$${assemble.id}\\.output\\.(\\w+)$`))?.[1];
        if (field === undefined) return `<mark title="動かすときに入る値">${esc(part)}</mark>`;
        const value = output[field];
        if (value === undefined) throw new Error(`${step}: ${part} の欄 ${field} を、${assemble.script} が返さない`); // 壊れた配線を、置き札で正しそうに見せない
        return esc(value);
      })
      .join("");
  const shown = [...(run.systemPrompt === undefined ? [] : [["systemPrompt", run.systemPrompt]]), ["prompt", run.prompt]] as [string, string][];
  const body = shown.map(([key, template]) => `<h3>${key}</h3>\n<pre>${fill(template)}</pre>`).join("\n");
  const close = '<form method="dialog"><button type="submit">閉じる</button></form>';
  return { w, h, draw, dialog: `<dialog id="${anchor(id)}">\n${close}\n<h2>${esc(id)}（${esc(step)}）</h2>\n${body}\n</dialog>` };
}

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
  const [dx, dy] = [20, 70]; // 見出しの分だけ下げる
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
      (s) => `<path d="${path([s.startPoint, ...(s.bendPoints ?? []), s.endPoint].map(shift))}" fill="none" stroke="#90a4ae" stroke-width="1.6" marker-end="url(#ar)"/>`,
    );
  });
  const summary = String(doc.description ?? "").split(". ")[0] ?? "";
  const [w, h] = [Math.max((graph.width ?? 0) + 40, width(summary, 11) + 40, width(workflow, 18) + 40), (graph.height ?? 0) + 90];
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="'Noto Sans JP','Hiragino Sans',sans-serif">`,
    `<title>${esc(`${workflow} の流れの図（engine/figure/figure.ts が YAML から作る。手で直さない）`)}</title>`,
    `<defs><marker id="ar" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="#90a4ae"/></marker></defs>`,
    `<rect width="100%" height="100%" fill="#f5f7fa"/>`,
    text(20, 32, workflow, 'font-size="18" font-weight="800" fill="#1a237e"'),
    text(20, 52, summary, 'font-size="11" fill="#78909c"'),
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
    "<style>body{font-family:'Noto Sans JP','Hiragino Sans',sans-serif;margin:16px;color:#263238}pre{white-space:pre-wrap;background:#f5f7fa;padding:12px;border-radius:8px}mark{background:#ffe0b2}dialog{width:min(900px,90vw);max-height:85vh;border:none;border-radius:12px;box-shadow:0 8px 32px #0004}dialog::backdrop{background:#0006}dialog form{position:sticky;top:0;text-align:right}svg a{cursor:pointer}</style></head>",
    "<body>",
    `<p>${esc(`${FLOWS}/${workflow}.html`)}: engine/figure/figure.ts が YAML から作る。手で直さない。ステップのカードを押すと、そのステップの AI に渡る文が、図の上に重なって開く（閉じるボタンか Esc で閉じる）。<mark>色の付いた記号</mark>は、動かすときに入る値である。</p>`,
    svg,
    ...dialogs,
    "<script>for(const a of document.querySelectorAll('svg a')){a.addEventListener('click',(e)=>{const d=document.getElementById(a.getAttribute('href').slice(1));if(d instanceof HTMLDialogElement){e.preventDefault();d.showModal();}});}</script>",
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
