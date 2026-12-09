// 流れの図。ワークフローごとに、段をカード、depends_on を矢印にした SVG を、YAML から作る（docs/flows/<名前>.svg）。
// 使い方: bun run --cwd dev fix が、作り直して書く。bun run --cwd dev check は --check を付けて呼び、書かずに比べて、違えば失敗する（Biome の check と --write の分け方と同じ）。
// 足した訳: ワークフローの YAML は、ステップを include: で取り込むので、1 枚だけ読んでも流れが分からず、オーナーが PR #48 の流れを追えなかった（issue #54）。
// 手で書いた流れの説明は、YAML が変わるたびに直す写しになるので、図は YAML から作り、写しを持たない（開発ルール 1.5）。
// 図に写すのは、ワークフロー、取り込んだステップ、aliases.yaml に書いてある物だけである。部品の中身（AI に頼む文）は開かず、名前と種類だけを並べる。
// 箱の位置と線の道筋は、配置の道具（ELK の layered。elkjs を dev/package.json で版を固定）に任せ、ここは計算せずに描くだけにする。見た目は、オーナーが選んだ試作に合わせた。
// 外す条件: Archon が、1 本のワークフローの中の段を図にして出せるようになったら（いまの archon pack graph は、ワークフロー同士のつながりだけを出す）。
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ELK from "../../dev/node_modules/elkjs/lib/elk.bundled.js";
import type { ElkNode } from "../../dev/node_modules/elkjs/lib/elk-api";
import { NAME, PLACE } from "../expand/expand";
import { KINDS } from "../lint/rules";

export const FLOWS = "docs/flows"; // 図の置き場。中身は全部ここで作るので、ワークフローの無い図は消す

type Node = Record<string, unknown> & { id: string; depends_on?: string[] };
type Doc = { description?: string; inputs?: Record<string, unknown>; returns: string; nodes: Node[] };
type Card = { id: string; w: number; h: number; draw: (x: number, y: number) => string };
type Point = { x: number; y: number };
// ワークフローのノードで、図にするキー（と、図にしないと決めたキー）。ほかのキー（when:、workflow: など）が来たら、黙って落とさずに止め、ここを広げる。
const KNOWN = new Set(["id", "depends_on", "include", "script", "runtime", "with", "output_format"]);
const COLOR: Record<keyof typeof KINDS, string> = { personas: "#7c4dff", knowledge: "#0091ea", policies: "#00a86b", instructions: "#ff6d00", "runtime-notes": "#8d6e63" };
const esc = (body: string) => body.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const width = (body: string, px: number) => [...body].reduce((sum, c) => sum + (c.charCodeAt(0) > 255 ? px : px * 0.6), 0); // 字の幅の見積もり（全角は 1 字、半角は 0.6 字）
const text = (x: number, y: number, body: string, attrs: string) => `<text x="${x}" y="${y}" ${attrs}>${esc(body)}</text>`;

const pill = (id: string, label: string): Card => {
  const w = Math.max(90, width(label, 13) + 32);
  return {
    id,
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
  return { id, w, h: 52, draw };
};
// ステップのカード。ステップの形（部品を並べるノードと AI のノードの 2 つ）は、検査の step-has-the-shape が決めている。
function stepCard(id: string, step: string, doc: Doc, aliases: Record<string, Record<string, string>>): Card {
  const [assemble, run] = doc.nodes as [Node & { with: Record<string, string[]> }, Node & { model: string; allowed_tools: string[]; context?: string }];
  const materials = [...(assemble.with.system ?? []), ...(assemble.with.prompt ?? [])].map((name) => {
    const [kind = "", ...rest] = name.split("/");
    if (!Object.hasOwn(KINDS, kind)) throw new Error(`${step}: 部品 ${name} の種類（${kind}）が engine/lint/rules.ts の KINDS に無い`);
    return { label: KINDS[kind as keyof typeof KINDS], color: COLOR[kind as keyof typeof KINDS], name: rest.join("/") };
  });
  const alias = aliases[run.model];
  if (alias === undefined) throw new Error(`${step}: モデルの別名 ${run.model} が aliases.yaml に無い`);
  const model = `AI  ${alias.model} · effort ${alias.effort ?? "-"}`;
  const detail = [run.model, run.allowed_tools.join(" / "), ...(run.context === "fresh" ? ["新しい会話"] : [])].join("  ·  ");
  const w = Math.max(260, width(id, 15) + width(step, 11) + 50, width(detail, 10.5) + 50, ...materials.map((m) => width(m.name, 11.5) + width(m.label, 10) + 60));
  const h = 62 + materials.length * 24 + 58;
  const draw = (x: number, y: number) => {
    const out = [
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#fff" stroke="#d0d7e2"/>`,
      `<path d="M${x} ${y + 12} a12 12 0 0 1 12 -12 h${w - 24} a12 12 0 0 1 12 12 v24 h-${w} z" fill="#263238"/>`,
      text(x + 14, y + 24, id, 'font-size="15" font-weight="700" fill="#fff"'),
      text(x + w - 12, y + 24, step, 'text-anchor="end" font-size="11" fill="#b0bec5"'),
      text(x + 14, y + 54, "組み立てる部品（並べる順）", 'font-size="10" fill="#90a4ae"'),
    ];
    materials.forEach((m, i) => {
      const top = y + 62 + i * 24;
      const lw = width(m.label, 10) + 12;
      out.push(`<rect x="${x + 14}" y="${top}" width="${lw}" height="18" rx="9" fill="${m.color}"/>`);
      out.push(text(x + 14 + lw / 2, top + 13, m.label, 'text-anchor="middle" font-size="10" fill="#fff" font-weight="700"'));
      out.push(text(x + 22 + lw, top + 13, m.name, 'font-size="11.5" fill="#37474f"'));
    });
    const top = y + 62 + materials.length * 24 + 8;
    out.push(`<rect x="${x + 10}" y="${top}" width="${w - 20}" height="40" rx="8" fill="#fff3f0" stroke="#ffccbc"/>`);
    out.push(text(x + 22, top + 17, model, 'font-size="12" font-weight="700" fill="#d84315"'));
    out.push(text(x + 22, top + 32, detail, 'font-size="10.5" fill="#8d6e63"'));
    return out.join("");
  };
  return { id, w, h, draw };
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
  "elk.spacing.nodeNode": "28",
  "elk.layered.spacing.nodeNodeBetweenLayers": "48",
  "elk.layered.nodePlacement.strategy": "BRANDES_KOEPF",
};

// repo のワークフロー 1 本を、SVG の字にする。
export async function svg(repo: string, workflow: string): Promise<string> {
  const read = (file: string) => Bun.YAML.parse(readFileSync(join(repo, file), "utf8")) as Doc;
  const aliases = (Bun.YAML.parse(readFileSync(join(repo, "aliases.yaml"), "utf8")) as { aliases: Record<string, Record<string, string>> }).aliases;
  const doc = read(`${PLACE.workflow}/${workflow}.yaml`);
  const cards: Card[] = [pill("__in", ["入力", ...Object.keys(doc.inputs ?? {})].join("  "))];
  const edges: [string, string][] = [];
  for (const node of doc.nodes) {
    const unknown = Object.keys(node).filter((key) => !KNOWN.has(key));
    if (unknown.length > 0) throw new Error(`${workflow} の ${node.id}: 図にしていないキー（${unknown.join(", ")}）。engine/figure/figure.ts を広げる`);
    if (typeof node.include === "string") cards.push(stepCard(node.id, node.include, read(`${PLACE.step}/${node.include}.yaml`), aliases));
    else if (typeof node.script === "string") cards.push(scriptCard(node.id, node.script));
    else throw new Error(`${workflow} の ${node.id}: 図にしていない種類のノード。engine/figure/figure.ts を広げる`);
    for (const from of node.depends_on ?? ["__in"]) edges.push([from, node.id]);
  }
  cards.push(pill("__out", `返す  ${doc.returns}`));
  edges.push([doc.returns, "__out"]);
  const input: ElkNode = {
    id: "root",
    layoutOptions: LAYOUT,
    children: cards.map((card) => ({ id: card.id, width: card.w, height: card.h })),
    edges: edges.map(([from, to], i) => ({ id: `e${i}`, sources: [from], targets: [to] })),
  };
  const graph = await new ELK().layout(input);
  const [dx, dy] = [20, 70]; // 見出しの分だけ下げる
  const shift = (p: Point) => ({ x: p.x + dx, y: p.y + dy });
  const lines = (graph.edges ?? []).flatMap((edge) =>
    (edge.sections ?? []).map((s) => `<path d="${path([s.startPoint, ...(s.bendPoints ?? []), s.endPoint].map(shift))}" fill="none" stroke="#90a4ae" stroke-width="1.6" marker-end="url(#ar)"/>`),
  );
  const body = (graph.children ?? []).map((child) => cards.find((card) => card.id === child.id)?.draw((child.x ?? 0) + dx, (child.y ?? 0) + dy) ?? "");
  const summary = String(doc.description ?? "").split(". ")[0] ?? "";
  const [w, h] = [Math.max((graph.width ?? 0) + 40, width(summary, 11) + 40, width(workflow, 18) + 40), (graph.height ?? 0) + 90];
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="'Noto Sans JP','Hiragino Sans',sans-serif">`,
    `<title>${esc(`${workflow} の流れの図（engine/figure/figure.ts が YAML から作る。手で直さない）`)}</title>`,
    `<defs><marker id="ar" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0,1 L9,5 L0,9 z" fill="#90a4ae"/></marker></defs>`,
    `<rect width="100%" height="100%" fill="#f5f7fa"/>`,
    text(20, 32, workflow, 'font-size="18" font-weight="800" fill="#1a237e"'),
    text(20, 52, summary, 'font-size="11" fill="#78909c"'),
    ...lines,
    ...body,
    "</svg>",
    "",
  ].join("\n");
}

// 図を作り直す。check なら書かずに比べ、違う図の、根からのパスを返す（無い図、古い図、ワークフローの無い図）。
export async function figures(repo: string, check: boolean): Promise<string[]> {
  const workflows = readdirSync(join(repo, PLACE.workflow)).flatMap((file) => file.match(NAME)?.[1] ?? []);
  const want = new Map<string, string>(await Promise.all(workflows.map(async (name) => [`${FLOWS}/${name}.svg`, await svg(repo, name)] as const)));
  const have = existsSync(join(repo, FLOWS))
    ? readdirSync(join(repo, FLOWS))
        .filter((file) => file.endsWith(".svg")) // OS やエディターが作るファイル（.DS_Store など）は見ない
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
    console.error(`${stale.join(", ")}: error[figure-matches-yaml]: 流れの図が、ワークフローの YAML（取り込んだステップと aliases.yaml を含む）と合わない。理由: 古い図は、流れを誤って見せる。`);
    console.error(" = 直し方: bun run --cwd dev fix で作り直し、図を commit する。図は手で直さない。");
    process.exit(1);
  }
  for (const file of stale) console.log(`書いた: ${file}`);
  process.exit(0); // elkjs の中の疑似のワーカーが残って終わらないので、明示して終える
}
