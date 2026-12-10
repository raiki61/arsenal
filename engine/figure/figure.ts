// 流れの図。ワークフローごとに、段をカード、depends_on を線にした図を、YAML から作る（docs/flows/<名前>.svg と <名前>.html と、組んだ位置の控えの <名前>.json）。
// SVG はノードのつながりを見る物。HTML は同じ SVG に、ステップごとの、AI に渡る文（組み立てた結果）を足した 1 枚で、カードを押すと図の上に重なって開く（HTML の dialog。閉じるボタン、Esc、ダイアログの外を押すかで閉じる）。
// 使い方: bun run --cwd dev fix が、作り直して書く。図（SVG と HTML）は YAML と部品から作る写しなので、git に入れず（.gitignore）、見る人が手元で作る（置き場の README）。
// 位置の控え（JSON）は、配置の道具の無い所で図を組む load が読むので、git に入れる。
// bun run --cwd dev check は --check を付けて呼び、全部の図を書かずに作って、作れないとき（図にしていないキー、無いワークフローを呼ぶ、呼び出しの輪）に失敗する。
// 位置の控えは、作った物と入れた物を比べ、違えば失敗する（Biome の check と --write の分け方と同じ）。図を入れた物と比べないのは、比べる相手を git に持たないため。作れない図は、見る人が fix を打ったときに初めて分かるので、check で先に止める。
// 足した訳: ワークフローの YAML は、ステップを include: で取り込むので、1 枚だけ読んでも流れが分からず、オーナーが PR #48 の流れを追えなかった（issue #54）。
// 手で書いた流れの説明は、YAML が変わるたびに直す写しになるので、図は YAML から作り、写しを持たない（開発ルール 1.5）。
// ここが持つのは、図の組み方（YAML から、カードの中身と並べ方を決める）と、SVG と HTML へのまとめ方だけである（図の本体の描き方は stage.ts）。ほかの知識は、持ち主から引く: 置き場のフォルダの名前と部品の種類の呼び方（KINDS）は展開（engine/expand/）、
// モデルの値は aliases.yaml。AI に渡る文と、その中の部品ごとの範囲は、つなぐコード（engine/assemble/assemble.ts の parts）を呼んで作る（つなぎ方を、ここに写さない）。
// 箱の位置と線の道筋は、配置の道具（ELK の layered。elkjs を dev/package.json で版を固定）に任せる。見た目は、オーナーが選んだ試作を下限にした。
// 繰り返し（loop_group:）は、中の段を囲む枠にし、枠の見出しの下に、抜ける条件と回数の上限などを YAML の値のまま出し、右の余白に、回の終わりから頭へ戻る矢印を描く（issue #6。描き方は stage.ts）。
// 作り方は 2 段: 組む（build。YAML を、箱と線と位置のデータ Figure にする）と、描く（draw。Figure を SVG と HTML の字にする）。図の本体（枠、線、カード）を SVG にする所は、ブラウザの中でも動くように stage.ts に分けてある（描く図は Stage。Figure から toStage で作る）。図の上に別の物を重ねて描く物は、Figure か Stage を受け取り、HTML を読まない。配置の道具の無い所で図を組むときは、位置を控えから引く load で Figure を得る。
// 入れた日: 2026-12-09
// 位置の控えを比べる確かめ（placement-matches-yaml）の足した訳: 配置の道具の無い所（プラグインで入れただけの所）でも図を組めるように、位置を控えから読む形を足した（issue #64）。古い控えは図を誤って見せるので、check で止める。
// 根拠の事実: ステップに続きの問いを足した PR #88 を、控えを入れたブランチに取り込んだとき、ステップの YAML だけが変わり、git に入れた控えの 1 本で、そのステップのカードの幅と高さが、YAML から組む物と合わなくなった（取り込みの commit 94e5a71 で作り直した）。入れた日: 2026-12-10。外す条件: 控えから位置を読む物が無くなったとき。
// 外す条件: 図を描いて書く所（SVG と HTML）は、Archon が、1 本のワークフローの中の段を図にして出せるようになったら（いまの archon pack graph は、ワークフロー同士のつながりだけを出す）。組んだ図を外へ出す所（load、Figure、toStage）は、控えから図を組む物が無くなったとき。
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ElkExtendedEdge, ElkNode } from "../../dev/node_modules/elkjs/lib/elk-api";
import { FIELDS, parts } from "../assemble/assemble";
import { KINDS, NAME, PLACE } from "../expand/expand";
import { esc, fields, layers, render as renderSpans, spans } from "./spans";
import {
  body,
  DEFS,
  type Edge,
  type Face,
  FONT,
  FRAME,
  type Frame,
  type Framed,
  INK,
  loopTop,
  measure,
  PAD,
  type Point,
  RETURNS,
  ROOT,
  START,
  type Stage,
  stageSvg,
  text,
  title,
  width,
} from "./stage";
import { STYLE } from "./style";

export const FLOWS = "docs/flows"; // 図と位置の控えの置き場。SVG、HTML、JSON は全部ここで作るので、ワークフローの無い物は消す（ほかのファイルには触らない）
const flowFile = (workflow: string, ext: "svg" | "html" | "json") => `${FLOWS}/${workflow}.${ext}`; // ワークフロー 1 本の、図と控えのファイル

// ワークフローかステップの YAML 1 枚のうち、読む所。inputs は、入力の名前と宣言（default は、渡されなかったときの値）。returns は、結果を返すワークフローとステップだけが書く。
type Node = Record<string, unknown> & { id: string; depends_on?: string[]; include?: string; workflow?: string; with?: Record<string, unknown> };
type Doc = { inputs?: Record<string, { default?: unknown } | null>; returns?: string; nodes: Node[] };
// 定義の YAML を 1 枚読む。file は、repo の根からのパス。ワークフローとステップの置き場のパスは、ここだけで組む。
const readYaml = <T>(repo: string, file: string): T => Bun.YAML.parse(readFileSync(join(repo, file), "utf8")) as T;
const readDoc = (repo: string, file: string) => readYaml<Doc>(repo, file);
export const workflowFile = (name: string) => `${PLACE.workflow}/${name}.yaml`;
const readStep = (repo: string, include: string): Doc => readDoc(repo, `${PLACE.step}/${include}.yaml`);
// AI のノード（prompt: を持つ物）か。
const isAi = (node: Node): node is Node & { prompt: string } => typeof node.prompt === "string";
// ワークフローの YAML が、ステップの入力に渡す値（取り込むノードの with:）のうち、字の値を名前で引く。字でない値（並びなど）を渡すワークフローは、まだ無い。来たら、記号のまま出る。
const stringsOf = (passed: Record<string, unknown>) => (name: string) => (typeof passed[name] === "string" ? passed[name] : undefined);
// 取り込んだステップの中のノードの、記録に出る名前（<箱の id>__<ノードの id>。Archon の文書 reference/workflow-language.md の「Namespacing」）。
const inner = (box: string, id: string) => `${box}__${id}`;
// AI のノードの context: が、前のノードの会話を分岐して続ける形（{ resume: <ノード> }。Archon の文書 reference/workflow-language.md の context）なら、続ける元のノードの、記録に出る名前。
const resumes = (box: string, context: unknown) =>
  typeof context === "object" && context !== null && "resume" in context && typeof context.resume === "string" ? { resumes: inner(box, context.resume) } : {};
type Card = { face: Face; w: number; h: number; dialog?: { id: string; html: string } }; // face は描く中身、w と h はカードの幅と、中身が入る最小の高さ。dialog は、HTML 版でカードを押すと開く中身と、その名前
type Aliases = Record<string, Record<string, string>>;
// ワークフローのノードで、図にするキー（と、図にしないと決めたキー）。ほかのキー（when: など）が来たら、黙って落とさずに止め、ここを広げる。
const KNOWN = new Set(["id", "depends_on", "include", "script", "workflow", "loop_group", "runtime", "timeout", "with", "output_format"]);
// 繰り返し（loop_group:）のキー。nodes は枠の中の段に、ほかは枠の見出しの下に、YAML の値のまま出す（抜ける条件、回数の上限、上限に届いたときの扱い、会話の引き継ぎ）。ほかのキーが来たら止める。
const LOOP = ["until_bash", "until", "max_iterations", "on_exhausted", "fresh_context"];
// ステップの AI のノードで、図にするキー（と、図にしないと決めたキー）。ほかのキーが来たら、同じく止める（skills: と plugins: を黙って落とし、渡した道具が図から読めなかった。issue #56）。
const KNOWN_AI = new Set(["id", "depends_on", "context", "model", "allowed_tools", "skills", "plugins", "systemPrompt", "prompt", "output_type", "output_format"]);
const FOLLOW = "続きの問い（prompt）"; // 続きの問いの文の見出し。部品の並びの見出しと、開いた文の見出しに使う

// ---- カードの色と中身 ----
// 部品の種類の色。tint は札と範囲の薄い地の元の色、deep はその地の上で読める字の色。SVG の札も、開いた文の札も、ここから引く。
const COLOR: Record<keyof typeof KINDS, { tint: string; deep: string }> = {
  personas: { tint: "#8b5cf6", deep: "#6d28d9" },
  knowledge: { tint: "#0ea5e9", deep: "#0369a1" },
  policies: { tint: "#10b981", deep: "#047857" },
  instructions: { tint: "#f59e0b", deep: "#b45309" },
  "runtime-notes": { tint: "#64748b", deep: "#475569" },
};
const HEAD = 92; // SVG 版の、頭の見出しの高さ
// 枠の中の余白（配置の道具の書き方）。top は見出しの分、right は繰り返しの戻る矢印の分を足す。
const padding = (top: number, right = FRAME.side) => `[top=${top},left=${FRAME.side},bottom=${FRAME.side},right=${right}]`;
const LOOP_GAP = 12; // 繰り返しの枠の、値の行と中の箱の間
const LOOP_ARROW = 24; // 繰り返しの枠の、右の戻る矢印に空ける幅（右の余白に、その半分を足す）
// 繰り返しの YAML の値を確かめ、中の段と、見出しの下に出す値の行にする。図にしていない形かキーなら止める。at は、止める文に出す場所。
function loopSpec(at: string, value: unknown): { nodes: Node[]; lines: string[] } {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error(`${at}: 繰り返しの図にしていない形（loop_group がキーと値の対応表でない）。engine/figure/figure.ts を広げる`);
  const group = value as Record<string, unknown> & { nodes?: Node[] };
  const extra = Object.keys(group).filter((key) => key !== "nodes" && !LOOP.includes(key));
  if (extra.length > 0 || !Array.isArray(group.nodes)) throw new Error(`${at}: 繰り返しの図にしていないキー（${extra.join(", ") || "nodes が無い"}）。engine/figure/figure.ts を広げる`);
  const lines = LOOP.filter((key) => group[key] !== undefined).map((key) => `${key}: ${typeof group[key] === "string" ? group[key] : JSON.stringify(group[key])}`);
  return { nodes: group.nodes, lines };
}
const cardOf = (face: Face, dialog?: Card["dialog"]): Card => ({ face, ...measure(face), ...(dialog === undefined ? {} : { dialog }) });

// ステップのカード。AI のノード（prompt: を持つ物）と、その前に部品を並べるスクリプトのノードを、1 枚のカード（描く中身の Face）にする。
// AI に渡る文は、つなぐコードを呼んで作る。repo は、部品を読む根。passed は、ワークフローの YAML が、このステップの入力に渡す値（取り込むノードの with:）。
function stepCard(id: string, step: string, doc: Doc, aliases: Aliases, repo: string, passed: Record<string, unknown>): Card {
  type Ai = Node & { prompt: string; model: string; systemPrompt?: string; allowed_tools?: string[]; context?: unknown; skills?: string[]; plugins?: string[] };
  // 1 つ目の AI のノードと、続きの問い（同じ会話を続ける 2 つ目の AI のノード。ステップの型が、問いの文のほかを 1 つ目と同じ値にする）。
  const [ai, follow, ...rest] = doc.nodes.filter(isAi) as Ai[];
  if (rest.length > 0) throw new Error(`${step}: AI のノードが 3 つ以上ある。engine/figure/figure.ts を広げる`);
  const assemble = doc.nodes.find((node) => typeof node.script === "string") as (Node & { script: string; with: Record<string, string[]> }) | undefined;
  if (ai === undefined || assemble === undefined) throw new Error(`${step}: AI のノードと、部品を並べるスクリプトのノードが無い`);
  if (assemble.script !== "assemble") throw new Error(`${step}: 部品を並べるスクリプトが ${assemble.script}。図が範囲を出せるのは、つなぐコード（assemble）だけ。engine/figure/figure.ts を広げる`);
  for (const node of [ai, ...(follow === undefined ? [] : [follow])]) {
    const unknown = Object.keys(node).filter((key) => !KNOWN_AI.has(key));
    if (unknown.length > 0) throw new Error(`${step} の ${node.id}: 図にしていないキー（${unknown.join(", ")}）。engine/figure/figure.ts を広げる`);
  }
  // 部品の並びの見出し。その並びが入る、AI のノードの欄の名前（開いた文の見出しと同じ字）にする。入る先が無ければ、with: の欄の名前のまま。
  const into = (key: string) =>
    (["systemPrompt", "prompt"] as const).find((name) => fields(ai[name] ?? "", assemble.id).includes(key)) ??
    (follow !== undefined && fields(follow.prompt, assemble.id).includes(key) ? FOLLOW : key);
  // 部品の札（字と色）。カードの並びと、開いた文の範囲の札が引く。開いた文の札は、部品のパスで引く
  const tags = new Map<string, { label: string; color: string; deep: string }>();
  const groups = Object.entries(assemble.with).map(([key, names]) => ({
    title: into(key),
    materials: names.map((name) => {
      const [kind = "", ...rest] = name.split("/");
      if (!Object.hasOwn(KINDS, kind)) throw new Error(`${step}: 部品 ${name} の種類（${kind}）が engine/expand/expand.ts の KINDS に無い`);
      const known = kind as keyof typeof KINDS;
      tags.set(name, { label: `${KINDS[known]}  ${name}`, color: COLOR[known].tint, deep: COLOR[known].deep });
      return { label: KINDS[known], color: COLOR[known].tint, deep: COLOR[known].deep, name: rest.join("/") };
    }),
  }));
  const alias = aliases[ai.model];
  if (alias === undefined) throw new Error(`${step}: モデルの別名 ${ai.model} が aliases.yaml に無い`);
  const model = `${alias.model} · effort ${alias.effort ?? "-"}`;
  const detail = [ai.model, ...(ai.context === "fresh" ? ["新しい会話"] : []), ...(follow === undefined ? [] : ["続けて同じ会話に続きの問い"])].join("  ·  ");
  // 渡す道具（使えるツール、スキル、プラグイン）。YAML の値をそのまま、AI の箱の中に、札を付けた行で出す（ツールは 1 行にまとめ、スキルとプラグインは 1 つ 1 行）。書いていない物の行は出さない。
  const allowed = ai.allowed_tools ?? [];
  const tools = [
    ...(allowed.length === 0 ? [] : [{ label: "ツール", name: allowed.join(" / ") }]),
    ...(ai.skills ?? []).map((name) => ({ label: "スキル", name })),
    ...(ai.plugins ?? []).map((name) => ({ label: "プラグイン", name })),
  ];
  // AI に渡る文。スクリプトの出力（$<id>.output.<欄>）は、動かした結果で埋め、部品ごとの範囲に分けて出す。ほかの $ の記号は、動かすときに入る値なので、置き札にする。
  // 範囲の並べ方と HTML の形は、spans.ts にある。ここは、つなぐコードの返す範囲と、札の字と色を渡すだけ。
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
  const shown = [...(ai.systemPrompt === undefined ? [] : [["systemPrompt", ai.systemPrompt]]), ["prompt", ai.prompt], ...(follow === undefined ? [] : [[FOLLOW, follow.prompt]])] as [
    string,
    string,
  ][];
  const body = shown.map(([key, template]) => `<h3>${key}</h3>\n<div class="text">${fill(template)}</div>`).join("\n");
  const head = `<header><h2>${esc(id)}<small>${esc(step)}</small></h2><form method="dialog"><button type="button" class="close" data-go="-1" title="前のステップ（←）" aria-label="前のステップ">‹</button><button type="button" class="close" data-go="1" title="次のステップ（→）" aria-label="次のステップ">›</button><button type="submit" class="close" aria-label="閉じる">×</button></form></header>`;
  const name = esc(`step-${id}`); // id の字をそのまま使う（/ を替えると、別の id と重なりうる）
  const face: Face = {
    kind: "step",
    id,
    step,
    groups,
    model,
    detail,
    tools,
  };
  return cardOf(face, {
    id: name,
    html: `<dialog id="${name}">\n${head}\n<section tabindex="-1">\n<p class="legend">右の札は、その範囲の字の出どころ（部品、ステップの YAML、ワークフローの YAML）。<mark>$…</mark> は動かすときに入る値</p>\n${body}\n</section>\n</dialog>`,
  });
}

// ページ 1 枚の HTML（html）を、そこから読むスクリプトと CSS（script の src と link の href）を中に入れた 1 枚にまとめる。node_modules も、書き込める置き場も要らない（ファイルに書かない）。
// entry は、その HTML を置いたことにする場所で、読むファイルの相対パスは、ここから引く。読むファイルは、ブラウザの中で動く物だけにする。
// まとめるのは Bun（.bun-version）で、版を上げると、まとめた字が変わる。まとめた物は、git に入れない物（作り直す物）にだけ使う。
// minify の whitespace は外さない: 外すと、まとめた物にソースのファイルの場所が注記で残り、使う人のホームのパスが出る。
export async function onePage(entry: string, html: string): Promise<string> {
  const built = await Bun.build({ entrypoints: [entry], files: { [entry]: html }, compile: true, target: "browser", minify: { whitespace: true } });
  const [out] = built.outputs;
  if (out === undefined) throw new Error(`bundling ${entry} gave no output`);
  return out.text();
}

const LAYOUT = {
  "elk.algorithm": "layered",
  "elk.direction": "DOWN",
  "elk.edgeRouting": "ORTHOGONAL",
  "elk.hierarchyHandling": "INCLUDE_CHILDREN", // 枠（呼んだワークフローか繰り返し）をまたぐ線も、まとめて引かせる
  "elk.spacing.nodeNode": "28",
  "elk.layered.spacing.nodeNodeBetweenLayers": "48",
  "elk.layered.nodePlacement.strategy": "BRANDES_KOEPF",
};

// HTML 版の CSS。決まりは style.ts に書き、ここは、色（INK）と字体（FONT）を変数にした宣言（stage.ts の ROOT）を 1 度だけ渡す。
const CSS = `${ROOT}${STYLE}`;

// 組んだ図。ワークフロー 1 本を、箱と線と、その位置にした物。描く関数（draw）と、同じ図の上に重ねて描く物が引く。位置と id の決まりは、描く図（stage.ts の Stage）と同じ。
export type Box = { id: string; x: number; y: number; h: number; card: Card; work?: Work }; // カード 1 枚。幅は card.w。h は配置で決まった高さ（同じ段で揃えて伸ばすと、card.h より高い）
export type Figure = { workflow: string; w: number; h: number; frames: Frame[]; boxes: Box[]; edges: Edge[] }; // 枠と箱の並びは、YAML に書いた順（呼んだワークフローの中の物は、枠の位置に入る。入口と返す物の札は最後）
type Spot = { id: string; x: number; y: number; w: number; h: number }; // 箱 1 つの位置と大きさ
// 箱の、動かしたときの形。図の上に重ねる物が、実行の記録を箱に結び、AI に渡った文を実行の値で埋めるのに使う。図の本体のワークフローのノードの箱にだけ付く（呼んだワークフローの中の箱と、入口と返す物の札には無い）。
// nodes は、記録に出るノード（取り込んだステップの中のノードの名前は inner の形）と、AI のノードなら、渡す文（system は systemPrompt）。
// resumes は、前のノードの会話を分岐して続ける AI のノード（context: { resume: <ノード> }）の、続ける元のノードの記録に出る名前。
// exit は、箱の済みと出力を決めるノードの名前（取り込んだステップなら returns のノード。returns が無ければ、最後のノード）。種類（AI のステップかスクリプトか）と依存は、使う側が nodes と、箱どうしの線から出す。
export type Work = { exit: string; nodes: { name: string; ai?: { system?: Chunk[]; prompt: Chunk[]; resumes?: string } }[] };
// AI に渡る文の、ひと続き。text は、定義に書いた字。ほかは $ の記号（ref）で、値の出どころを付ける: node は、記録のノードの出力（path は、出力の JSON の中の欄の道）。
// input は、実行に渡す入力の名前。value は、定義が決めた値（入力の既定の値か、ワークフローがステップの入力に渡す、字でない値。無ければ undefined）。出どころの無い記号（$ARTIFACTS_DIR など、Archon が動かすときに入れる値）は、value が undefined。
export type Chunk = { text: string } | { ref: string; node: string; path: string[] } | { ref: string; input?: string; value: unknown };

// repo のワークフロー 1 本の、カードと、配置の道具に渡す箱と線（位置はまだ無い）。
// ワークフローとステップの YAML に、図にしていないキーや、無い物の名指しがあれば、止める。
function compose(repo: string, workflow: string): { cards: Map<string, Card>; frames: Map<string, Framed>; steps: ElkNode[]; laid: ElkNode; works: Map<string, Work> } {
  const aliases = readYaml<{ aliases: Aliases }>(repo, "aliases.yaml").aliases;
  const cards = new Map<string, Card>();
  const frames = new Map<string, Framed>(); // 枠の id と、枠の中身
  const steps: ElkNode[] = []; // ステップのカードの箱（呼んだワークフローの中の物も）。配置の後で、同じ段の物の高さを揃える
  const edges: [string, string][] = [];
  // 1 本のワークフローの段を足し、その YAML と、入口の段と、親へ返す段（returns）と、カードの段ごとの済ませるノード（finals）を返す。呼んだワークフローは、枠の中に同じく足す。
  const add = (name: string, prefix: string, calling: string[]): { doc: Doc; nodes: ElkNode[]; entries: string[]; exit?: string; finals: Map<string, { node: Node; exit: string; step?: Doc }> } => {
    if (calling.includes(name)) throw new Error(`${[...calling, name].join(" → ")}: ワークフローの呼び出しが輪になっている`);
    const file = workflowFile(name);
    if (!existsSync(join(repo, file))) throw new Error(`${calling.at(-1)}: 呼んだワークフロー ${name}（${file}）が無い`);
    const doc = readDoc(repo, file);
    const placed = place(name, doc.nodes, prefix, calling);
    return { ...placed, doc, exit: doc.returns === undefined ? undefined : placed.exit(doc.returns, "returns") };
  };
  // 段の並び（ワークフローの nodes か、繰り返しの中の nodes）を箱にし、並びの中の depends_on を線にする。name は、止める文に出すワークフローの名前。
  // finals は、カードの段の id と、その段を済ませるノードの、記録に出る名前（exit）と、取り込んだステップの YAML。Work と、ワークフローの値の中の出力の記号の両方が引く
  const place = (name: string, list: Node[], prefix: string, calling: string[]) => {
    const nodes: ElkNode[] = [];
    const exits: Record<string, string> = {}; // 段の id と、そこから線が出る箱。箱に入る線は、いつもその段の箱（prefix + id）に入る
    const finals = new Map<string, { node: Node; exit: string; step?: Doc }>();
    for (const node of list) {
      const id = `${prefix}${node.id}`;
      const unknown = Object.keys(node).filter((key) => !KNOWN.has(key));
      if (unknown.length > 0) throw new Error(`${name} の ${node.id}: 図にしていないキー（${unknown.join(", ")}）。engine/figure/figure.ts を広げる`);
      if (typeof node.workflow === "string") {
        const called = add(node.workflow, `${id}/`, [...calling, name]);
        frames.set(id, { kind: "workflow", workflow: node.workflow });
        nodes.push({ id, children: called.nodes, layoutOptions: { ...LAYOUT, "elk.padding": padding(FRAME.top) } }); // 間隔の設定は子の箱に引き継がれないので、枠にも渡す
        exits[node.id] = called.exit ?? id; // 親から読めるのは、呼んだワークフローの returns だけなので、線はそこから出す。returns が無ければ、枠から出す
        continue;
      }
      if (node.loop_group !== undefined) {
        const group = loopSpec(`${name} の ${node.id}`, node.loop_group);
        const looped = place(name, group.nodes, `${id}/`, calling);
        const lines = group.lines;
        frames.set(id, { kind: "loop", loop: lines });
        // 中の段は外の段を depends_on に書けない（Archon の文書 guides/loop-nodes.md の「sealed」）ので、外からの線は枠に入れ、外への線は枠から出す（外が $<id>.output で読むのは最後の回の出力で、出力の札で集めて読めば全部の回の出力）。
        const wide = Math.max(...lines.map((line) => width(line, 10.5))) + FRAME.side * 2 + LOOP_ARROW;
        nodes.push({
          id,
          children: looped.nodes,
          layoutOptions: {
            ...LAYOUT,
            "elk.padding": padding(loopTop(lines) + LOOP_GAP, FRAME.side + LOOP_ARROW / 2),
            "elk.nodeSize.constraints": "MINIMUM_SIZE",
            "elk.nodeSize.minimum": `(${wide},0)`,
          },
        });
        exits[node.id] = id;
        continue;
      }
      let card: Card;
      if (typeof node.include === "string") {
        const step = readStep(repo, node.include);
        card = stepCard(id, node.include, step, aliases, repo, (node.with ?? {}) as Record<string, unknown>);
        const exit = step.returns ?? step.nodes.at(-1)?.id;
        if (exit === undefined || !step.nodes.some((n) => n.id === exit)) throw new Error(`${name} の ${node.id}: 取り込んだ ${node.include} に、返すノード（${exit ?? "最後のノード"}）が無い`);
        finals.set(node.id, { node, exit: inner(node.id, exit), step });
      } else if (typeof node.script === "string") {
        card = cardOf({ kind: "script", id, script: node.script });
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
    for (const node of list) for (const from of node.depends_on ?? []) edges.push([exit(from, "depends_on"), `${prefix}${node.id}`]);
    const entries = list.filter((node) => (node.depends_on ?? []).length === 0).map((node) => `${prefix}${node.id}`);
    return { nodes, entries, exit, finals };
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
            ...(isAi(n) ? { ai: { ...(typeof n.systemPrompt === "string" ? { system: chunks(n.systemPrompt) } : {}), prompt: chunks(n.prompt), ...resumes(id, n.context) } } : {}),
          }));
    works.set(id, { exit: final, nodes: own });
  }
  // 入力と、返す物のラベル。返す物は、returns を書いたワークフローにだけ出す。
  // 頭の札は「開始」。線は、前を待たずに動き出す段へ引く（入力の値の行き先ではない。値をどの段が使うかは、段の開いた文に $INPUTS.<名前> で出る）。入力の名前は、札に添える。
  const inputs = Object.keys(doc.inputs ?? {});
  const ends: [string, Card][] = [[START, cardOf({ kind: "pill", label: ["開始", ...(inputs.length === 0 ? [] : [`入力 ${inputs.join(" ")}`])].join("  ·  ") })]];
  for (const entry of top.entries) edges.push([START, entry]);
  if (top.exit !== undefined) {
    ends.push([RETURNS, cardOf({ kind: "pill", label: `返す  ${doc.returns}` })]);
    edges.push([top.exit, RETURNS]);
  }
  for (const [id, card] of ends) cards.set(id, card);
  const laid: ElkNode = {
    id: "root",
    layoutOptions: LAYOUT,
    children: [...top.nodes, ...ends.map(([id, card]) => ({ id, width: card.w, height: card.h }))],
    edges: edges.map(([from, to], i): ElkExtendedEdge => ({ id: `e${i}`, sources: [from], targets: [to] })),
  };
  return { cards, frames, steps, laid, works };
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
  const { cards, frames, steps, laid, works } = compose(repo, workflow);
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
    const framed = frames.get(id);
    if (framed !== undefined) shapes.push({ id, ...framed, x, y, w, h });
    else {
      const card = cards.get(id);
      if (card === undefined) throw new Error(`${workflow}: ${id} のカードが無い`);
      boxes.push({ id, x, y, h, card, work: works.get(id) });
    }
  }
  return {
    workflow,
    w: graph.width ?? 0,
    h: graph.height ?? 0,
    frames: shapes,
    boxes,
    edges,
  };
}

// 組んだ位置の控え（docs/flows/<名前>.json）。組んだ図から、カードの中身を除き、箱の幅を足した物。fix が書き、check が作り直して比べる。
// 置く訳: 配置の道具は dev/ にしか無く、プラグインで入れただけの環境（dev/ の bun install をしていない）では組めない。図の上に重ねて描く物のうち、配置の道具の無い所で動く物は、位置をここから読む。
// 外す条件: 図を使う所でも配置の道具が動くようになったとき（配置の道具を dev/ の外で入れる決定をしたときなど）か、控えから位置を読む物が無くなったとき。
export type Placed = Omit<Figure, "boxes"> & { boxes: Spot[] };
// 組んだ図から、箱のカードの中身を除き、幅を足す（控えに書く形）。
export const toPlaced = (figure: Figure): Placed => ({ ...figure, boxes: figure.boxes.map(({ id, x, y, h, card }) => ({ id, x, y, w: card.w, h })) });
const placed = (figure: Figure): string => `${JSON.stringify(toPlaced(figure), null, 2)}\n`;
// 控えの字を読む。書く形（Placed）と同じ形の物だけを、確かめた欄から組み直して返し、JSON として読めないか、形が違えば undefined（控えは手で直さない物なので、違えば作り直させる）。
function readPlaced(text: string): Placed | undefined {
  const obj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
  const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
  const str = (x: unknown): x is string => typeof x === "string";
  // 並びの全部が読めたときだけ、読んだ物の並び
  const all = <T>(x: unknown, each: (y: unknown) => T | undefined): T[] | undefined => {
    if (!Array.isArray(x)) return undefined;
    const out: T[] = [];
    for (const y of x) {
      const got = each(y);
      if (got === undefined) return undefined;
      out.push(got);
    }
    return out;
  };
  const spot = (x: unknown): Spot | undefined => (obj(x) && str(x.id) && num(x.x) && num(x.y) && num(x.w) && num(x.h) ? { id: x.id, x: x.x, y: x.y, w: x.w, h: x.h } : undefined);
  const framed = (x: Record<string, unknown>): Framed | undefined => {
    if (x.kind === "workflow" && str(x.workflow)) return { kind: "workflow", workflow: x.workflow };
    const loop = x.kind === "loop" ? all(x.loop, (line) => (str(line) ? line : undefined)) : undefined;
    return loop === undefined ? undefined : { kind: "loop", loop };
  };
  const frame = (x: unknown): Frame | undefined => {
    const at = spot(x);
    const inside = obj(x) ? framed(x) : undefined;
    return at === undefined || inside === undefined ? undefined : { id: at.id, ...inside, x: at.x, y: at.y, w: at.w, h: at.h };
  };
  const point = (x: unknown): Point | undefined => (obj(x) && num(x.x) && num(x.y) ? { x: x.x, y: x.y } : undefined);
  const edge = (x: unknown): Edge | undefined => {
    const points = obj(x) ? all(x.points, point) : undefined;
    return obj(x) && str(x.from) && str(x.to) && points !== undefined ? { from: x.from, to: x.to, points } : undefined;
  };
  let x: unknown;
  try {
    x = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!obj(x) || !str(x.workflow) || !num(x.w) || !num(x.h)) return undefined;
  const [frames, boxes, edges] = [all(x.frames, frame), all(x.boxes, spot), all(x.edges, edge)];
  return frames !== undefined && boxes !== undefined && edges !== undefined ? { workflow: x.workflow, w: x.w, h: x.h, frames, boxes, edges } : undefined;
}

// 使う人の画面に出す、止める訳（英語）。図を使う物は、これを投げた所を止める所として文だけを出し、ほかの失敗（コードの誤り）と分ける。
export class Stop extends Error {}

// repo のワークフロー 1 本を、組んだ位置の控えから組む。カードは YAML から作り、位置は控えから引く（配置の道具を使わない）。
// 控えは、YAML から組む物と 1 対 1 で合うときだけ使う（箱の id が重なりなく同じ、幅が同じで高さが下回らない、枠（呼んだワークフローか繰り返し）とその中身が同じ、線が数も含めて同じ）。合わなければ止める。
// 読むのは配置の道具の無い所（使う人の手元）なので、止めるときは英語の文で Stop を投げる。YAML から組めないとき（図にしていないキーなど）は、組む所の日本語の文を cause に入れ、使う人に打てる次の手を英語で言う。
export function load(repo: string, workflow: string): Figure {
  // 定義の無いワークフロー（名前を替えたか消した物）は、組めない訳を、組む所の文で包まずに言う
  if (!existsSync(join(repo, workflowFile(workflow)))) throw new Stop(`the workflow ${workflow} has no definition (${workflowFile(workflow)}) in this repository`);
  let composed: ReturnType<typeof compose>;
  try {
    composed = compose(repo, workflow);
  } catch (error) {
    throw new Stop(
      `the flow figure of ${workflow} cannot be built from its current definition: the definition uses something the figure does not draw yet (such as a when: node), or it is broken. Report the workflow name to the arsenal maintainers; in a clone of arsenal with dev/ installed, bun run --cwd dev check names the cause`,
      { cause: error },
    );
  }
  const { cards, frames, laid, works } = composed;
  const file = flowFile(workflow, "json");
  const stale = `${file} does not match the workflow definition; regenerate it with bun run --cwd dev fix`;
  if (!existsSync(join(repo, file))) throw new Stop(`${file} is missing; generate it with bun run --cwd dev fix`);
  const stored = readPlaced(readFileSync(join(repo, file), "utf8"));
  if (stored === undefined) throw new Stop(`${file} is not in the shape the figure writes; regenerate it with bun run --cwd dev fix`);
  // 箱、枠、線を、並べ替えてつないだ字で比べる（YAML から組む側の箱と枠の id は重ならないので、控えの側の重なりも、ここで違いになる）
  const key = (xs: Iterable<string>) => [...xs].sort().join("\n");
  const lines = (edges: { from: string; to: string }[]) => key(edges.map((e) => `${e.from} ${e.to}`));
  const wanted = (graph: ElkNode) => (graph.edges ?? []).map((e) => ({ from: e.sources[0] ?? "", to: e.targets[0] ?? "" }));
  if (
    key(stored.boxes.map((b) => b.id)) !== key(cards.keys()) ||
    key(stored.frames.map(({ id, x, y, w, h, ...inside }) => `${id} ${JSON.stringify(inside)}`)) !== key([...frames].map(([id, inside]) => `${id} ${JSON.stringify(inside)}`)) ||
    lines(stored.edges) !== lines(wanted(laid))
  )
    throw new Stop(stale);
  const boxes = stored.boxes.map(({ id, x, y, w, h }) => {
    const card = cards.get(id);
    if (card === undefined || card.w !== w || h < card.h) throw new Stop(stale);
    return { id, x, y, h, card, work: works.get(id) };
  });
  return { workflow, w: stored.w, h: stored.h, frames: stored.frames, boxes, edges: stored.edges };
}

// 組んだ図から、描く図（Stage）を作る。カードの中身と、押すと開く文の名前だけを渡す（開く文の HTML は渡さない）。
export const toStage = (figure: Figure): Stage => ({
  ...figure,
  boxes: figure.boxes.map(({ id, x, y, h, card }) => ({ id, x, y, h, face: card.face, ...(card.dialog === undefined ? {} : { link: card.dialog.id }) })),
});

// 組んだ図を、SVG と HTML の字にする。
// 図の本体（枠、線、カード）は 1 度だけ描き、SVG 版は見出しと地の色を足して包み、HTML 版は本体だけを入れて、見出しは HTML で出す。
export async function draw(figure: Figure): Promise<{ svg: string; html: string }> {
  const { workflow } = figure;
  const stage = toStage(figure);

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
    body(stage, false),
    "</g>",
    "</svg>",
    "",
  ].join("\n");

  // HTML 版: 本体だけの SVG を入れ、見出しと操作の帯は HTML で出す。
  const dialogs = figure.boxes.flatMap((box) => (box.card.dialog === undefined ? [] : [box.card.dialog.html])); // 開く文は、YAML に書いた順
  const html = await onePage(
    join(import.meta.dir, "flow.html"),
    [
      "<!doctype html>",
      '<html lang="ja">',
      `<head><meta charset="utf-8"><title>${esc(workflow)} の流れの図</title>`,
      `<style>${CSS}</style></head>`,
      "<body>",
      `<!-- ${flowFile(workflow, "html")} は、engine/figure/figure.ts が YAML から作る。手で直さない。 -->`,
      `<header class="top"><div><p>WORKFLOW</p><h1>${esc(workflow)}</h1></div></header>`,
      `<main id="stage">\n${stageSvg(stage)}\n</main>`,
      '<div class="zoom" title="つかむかホイールで動かす · Ctrl か ⌘ とホイールで拡大と縮小"><button type="button" class="z" data-zoom="out" aria-label="縮小">−</button><button type="button" class="z" data-zoom="fit">全体</button><button type="button" class="z" data-zoom="one" title="100% に戻す">100%</button><button type="button" class="z" data-zoom="in" aria-label="拡大">＋</button><span>カードを押すと、AI に渡る文が開く</span></div>',
      ...dialogs,
      '<script type="module" src="./viewer.ts"></script>',
      "</body>",
      "</html>",
      "",
    ].join("\n"),
  );
  return { svg, html };
}

// 全部の図を、書かずに作る（作れなければ build が投げる）。want は、書く物（根からのパスと中身）。have は、書く物（図と控え）のうち、置き場にある物
async function figures(repo: string) {
  const workflows = readdirSync(join(repo, PLACE.workflow)).flatMap((file) => file.match(NAME)?.[1] ?? []);
  const want = new Map<string, string>();
  for (const name of workflows) {
    const figure = await build(repo, name);
    const { svg, html } = await draw(figure);
    want.set(flowFile(name, "svg"), svg).set(flowFile(name, "html"), html).set(flowFile(name, "json"), placed(figure));
  }
  // 書く物（図と控え）のうち、置き場にある物。置き場のほかのファイル（README、OS やエディターが作るファイル）には触らない
  const have = existsSync(join(repo, FLOWS))
    ? readdirSync(join(repo, FLOWS))
        .filter((file) => /\.(svg|html|json)$/.test(file))
        .map((file) => `${FLOWS}/${file}`)
    : [];
  return { want, have };
}
// 位置の控えのうち、作った物と違う物（無い控え、古い控え、ワークフローの無い控え）の、根からのパス
export async function staleFigures(repo: string): Promise<string[]> {
  const { want, have } = await figures(repo);
  return [...new Set([...want.keys(), ...have])].filter((file) => file.endsWith(".json") && (!existsSync(join(repo, file)) || readFileSync(join(repo, file), "utf8") !== want.get(file))).sort();
}
// 図と控えを書いて、ワークフローの無い図と控えを消し、書いたファイルの根からのパスを返す
export async function writeFigures(repo: string): Promise<string[]> {
  const { want, have } = await figures(repo);
  mkdirSync(join(repo, FLOWS), { recursive: true });
  for (const file of have) if (!want.has(file)) rmSync(join(repo, file));
  for (const [file, body] of want) writeFileSync(join(repo, file), body);
  return [...want.keys()];
}

if (import.meta.main) {
  const check = process.argv.includes("--check");
  const root = join(import.meta.dir, "../..");
  const files = check ? await staleFigures(root) : await writeFigures(root);
  // elkjs は、読み込んだときに、ワーカーの中だと見なして全体の onmessage に受け口を置き、Bun はそれが在ると終わらない。外して、自然に終わらせる。
  globalThis.onmessage = null;
  if (check && files.length > 0) {
    console.error(
      `${files.join(", ")}: error[placement-matches-yaml]: 流れの図の位置の控えが、ワークフローの YAML（取り込んだステップ、部品、aliases.yaml を含む）から組んだ図と合わない。理由: 配置の道具の無い所で図を組むときは、位置を控えから読むので、古い控えは図を誤って見せる。`,
    );
    console.error(" = 直し方: bun run --cwd dev fix で作り直し、控えを commit する。控えは手で直さない。");
    process.exitCode = 1;
  } else if (!check) for (const file of files) console.log(`書いた: ${file}`);
}
