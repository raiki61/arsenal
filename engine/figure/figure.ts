// 流れの図。ワークフローごとに、段（ノード）を箱、depends_on を矢印にした SVG を、YAML から作る（docs/flows/<名前>.svg）。
// 使い方: bun run --cwd dev fix が、作り直して書く。bun run --cwd dev check は --check を付けて呼び、書かずに比べて、違えば失敗する（biome の check と --write の分け方と同じ）。
// 足した訳: ワークフローの YAML は、ステップを include: で取り込むので、1 枚だけ読んでも流れが分からず、オーナーが PR #48 の流れを追えなかった（issue #54）。
// 手で書いた流れの説明は、YAML が変わるたびに直す写しになるので、図は YAML から作り、写しを持たない（開発ルール 1.5）。
// 図にするのは YAML に書いてある物だけで、AI に頼む文（部品の中身）は開かず、部品の名前だけを添える。
// 箱の並べ方は自前で計算せず、Graphviz（dot）に任せる。WASM の版（@viz-js/viz）を dev/package.json で固定し、どの端末でも同じ字の SVG にする。
// 外す条件: Archon が、1 本のワークフローの中の段を図にして出せるようになったら（いまの archon pack graph は、ワークフロー同士のつながりだけを出す）。
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { instance } from "../../dev/node_modules/@viz-js/viz";
import { NAME, PLACE } from "../expand/expand";

export const FLOWS = "docs/flows"; // 図の置き場。中身は全部ここで作るので、ワークフローの無い図は消す

type Node = Record<string, unknown> & { id: string; depends_on?: string[] };
type Doc = { nodes: Node[]; returns?: string };
// 図にするキー（と、図にしないと決めたキー）。ほかのキー（when: など）が来たら、黙って落とさずに止め、ここを広げる。
const KNOWN = new Set(["id", "depends_on", "include", "script", "runtime", "with", "output_format", "context", "model", "allowed_tools", "systemPrompt", "prompt"]);
const escaped = (text: string) => text.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
const quote = (text: string) => `"${escaped(text)}"`;
const label = (lines: string[]) => `"${lines.map((line) => `${escaped(line)}\\l`).join("")}"`; // \l は、行を左に寄せる改行

// repo のワークフロー 1 本を、Graphviz の dot の字にする。
export function dot(repo: string, workflow: string): string {
  const read = (path: string) => Bun.YAML.parse(readFileSync(join(repo, path), "utf8")) as Doc;
  const aliases = (Bun.YAML.parse(readFileSync(join(repo, "aliases.yaml"), "utf8")) as { aliases: Record<string, Record<string, string>> }).aliases;
  const out: string[] = [];
  // 1 本の YAML（ワークフローか、取り込んだステップ）の段を足し、入口と出口の段の名前を返す。
  const add = (doc: Doc, prefix: string, where: string): { entry: string[]; exit: string } => {
    const ends: Record<string, { entry: string[]; exit: string }> = {};
    for (const node of doc.nodes) {
      const unknown = Object.keys(node).filter((key) => !KNOWN.has(key));
      if (unknown.length > 0) throw new Error(`${where} の ${node.id}: 図にしていないキー（${unknown.join(", ")}）。engine/figure/figure.ts を広げる`);
      const name = `${prefix}${node.id}`;
      if (typeof node.include === "string") {
        out.push(`subgraph ${quote(`cluster_${name}`)} {`, `label=${quote(`${node.id}: include ${node.include}`)}; style=dashed;`);
        ends[node.id] = add(read(`${PLACE.step}/${node.include}.yaml`), `${name}__`, node.include);
        out.push("}");
      } else if (typeof node.script === "string") {
        const lists = Object.entries((node.with ?? {}) as Record<string, unknown>).flatMap(([key, value]) => (Array.isArray(value) ? [`${key}: ${value.join(", ")}`] : []));
        out.push(`${quote(name)} [label=${label([node.id, `script: ${node.script}`, ...lists])}];`);
        ends[node.id] = { entry: [name], exit: name };
      } else if (typeof node.prompt === "string") {
        const model = String(node.model);
        const value = aliases[model];
        const shown = value === undefined ? model : `${model} = ${[value.provider, value.model].join(" ")}, effort ${value.effort ?? "-"}`;
        const tools = Array.isArray(node.allowed_tools) ? node.allowed_tools.join(", ") : "-";
        out.push(`${quote(name)} [label=${label([`${node.id} (AI)`, `model: ${shown}`, `tools: ${tools}`])}, style="rounded,filled", fillcolor="#efe6fb"];`);
        ends[node.id] = { entry: [name], exit: name };
      } else throw new Error(`${where} の ${node.id}: 図にしていない種類の段。engine/figure/figure.ts を広げる`);
    }
    for (const node of doc.nodes)
      for (const from of node.depends_on ?? []) {
        const exit = ends[from]?.exit;
        if (exit === undefined) throw new Error(`${where} の ${node.id}: depends_on の ${from} が無い`);
        for (const entry of ends[node.id]?.entry ?? []) out.push(`${quote(exit)} -> ${quote(entry)};`);
      }
    const entry = doc.nodes.filter((node) => (node.depends_on ?? []).length === 0).flatMap((node) => ends[node.id]?.entry ?? []);
    const exit = ends[doc.returns ?? ""]?.exit;
    if (exit === undefined) throw new Error(`${where}: returns の ${doc.returns} が無い`);
    return { entry, exit };
  };
  const { exit } = add(read(`${PLACE.workflow}/${workflow}.yaml`), "", workflow);
  out.push(`${quote(exit)} [penwidth=2];`);
  const head = `digraph ${quote(workflow)} {\nlabel=${quote(`${workflow} (returns: bold box)`)}; labelloc=t; fontname=Helvetica;\nnode [shape=box, fontname=Helvetica, fontsize=11]; edge [color="#57606a"];`;
  return `${head}\n${out.join("\n")}\n}\n`;
}

// Graphviz は <title> を <svg> の直下に置かないので、図の代わりの文を、根の要素に足す（Biome の noSvgWithoutTitle）。
const labelled = (workflow: string, svg: string) => svg.replace("<svg ", `<svg role="img" aria-label="${workflow}: flow of nodes" `);

// 図を作り直す。check なら書かずに比べ、違う図の、根からのパスを返す（無い図、古い図、ワークフローの無い図）。
export async function figures(repo: string, check: boolean): Promise<string[]> {
  const viz = await instance();
  const workflows = readdirSync(join(repo, PLACE.workflow)).flatMap((file) => file.match(NAME)?.[1] ?? []);
  const want = new Map(workflows.map((name) => [`${FLOWS}/${name}.svg`, labelled(name, viz.renderString(dot(repo, name), { format: "svg" }))]));
  const have = existsSync(join(repo, FLOWS))
    ? readdirSync(join(repo, FLOWS))
        .filter((file) => file.endsWith(".svg")) // OS やエディターが作るファイル（.DS_Store など）は見ない
        .map((file) => `${FLOWS}/${file}`)
    : [];
  const stale = [...new Set([...want.keys(), ...have])].filter((path) => !existsSync(join(repo, path)) || readFileSync(join(repo, path), "utf8") !== want.get(path)).sort();
  if (!check) {
    mkdirSync(join(repo, FLOWS), { recursive: true });
    for (const path of stale) {
      const svg = want.get(path);
      if (svg === undefined) rmSync(join(repo, path));
      else writeFileSync(join(repo, path), svg);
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
  for (const path of stale) console.log(`書いた: ${path}`);
}
