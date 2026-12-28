// 流れの図。ワークフローごとに、段をカード、depends_on を線にした図を、YAML から作る（docs/flows/<名前>.svg と <名前>.html と、組んだ位置の控えの <名前>.json）。
// SVG はノードのつながりを見る物。HTML は同じ SVG に、ステップごとの、AI に渡る文（組み立てた結果）を足した 1 枚で、カードを押すと図の上に重なって開く（HTML の dialog。閉じるボタン、Esc、ダイアログの外を押すかで閉じる）。
// 使い方: bun run --cwd dev fix が、作り直して書く。図（SVG と HTML）は YAML と部品から作る写しなので、git に入れず（.gitignore）、見る人が手元で作る（置き場の README）。
// 位置の控え（JSON）は、配置の道具の無い所で図を組む load.ts が読むので、git に入れる。
// bun run --cwd dev check は --check を付けて呼び、全部の図を書かずに作って、作れないとき（図にしていないキー、無いワークフローを呼ぶ、呼び出しの輪）に失敗する。
// 位置の控えは、作った物と入れた物を比べ、違えば失敗する（Biome の check と --write の分け方と同じ）。図を入れた物と比べないのは、比べる相手を git に持たないため。作れない図は、見る人が fix を打ったときに初めて分かるので、check で先に止める。
// 足した訳: ワークフローの YAML は、ステップを include: で取り込むので、1 枚だけ読んでも流れが分からず、オーナーが PR #48 の流れを追えなかった（issue #54）。
// 手で書いた流れの説明は、YAML が変わるたびに直す写しになるので、図は YAML から作り、写しを持たない（開発ルールの「同じことを 2 か所に書かない」）。
// ここが持つのは、図の組み方（YAML から、カードの中身と並べ方を決める）と、SVG と HTML へのまとめ方だけである（図の本体の描き方は stage.ts）。ほかの知識は、持ち主から引く: 置き場のフォルダの名前と部品の種類の呼び方（KINDS）は展開（engine/expand/）、
// モデルの値は arsenal/aliases.yaml。AI に渡る文と、その中の部品ごとの範囲は、組み立てのコード（engine/assemble/assemble.ts の parts）を呼んで作る（つなぎ方を、ここに写さない）。
// 箱の位置と線の道筋は、配置の道具（ELK の layered。elkjs を dev/package.json で版を固定）に任せる。見た目は、オーナーが選んだ試作を下限にした。
// 繰り返し（loop_group:）は、中の段を囲む枠にし、枠の見出しの下に、抜ける条件と回数の上限などを YAML の値のまま出し、右の余白に、回の終わりから頭へ戻る矢印を描く（issue #6。描き方は stage.ts）。
// 作り方は 2 段: 組む（build。YAML を、箱と線と位置のデータ Figure にする）と、描く（draw。Figure を SVG と HTML の字にする）。図の本体（枠、線、カード）を SVG にする所は、ブラウザの中でも動くように stage.ts に分けてある（描く図は Stage。Figure から toStage で作る）。図の上に別の物を重ねて描く物は、Figure か Stage を受け取り、HTML を読まない。配置の道具の無い所で図を組むときは、位置を控えから引く load.ts の load で Figure を得る。
// 入れた日: 2026-12-09
// 位置の控えを比べる確かめ（placement-matches-yaml）の足した訳: 配置の道具の無い所（プラグインで入れただけの所）でも図を組めるように、位置を控えから読む形を足した（issue #64）。古い控えは図を誤って見せるので、check で止める。
// 根拠の事実: ステップに続きの問いを足した PR #88 を、控えを入れたブランチに取り込んだとき、ステップの YAML だけが変わり、git に入れた控えの 1 本で、そのステップのカードの幅と高さが、YAML から組む物と合わなくなった（取り込みの commit 94e5a71 で作り直した）。入れた日: 2026-12-10。外す条件: 控えから位置を読む物が無くなったとき。
// 外す条件: 図を描いて書く所（SVG と HTML）は、Archon が、1 本のワークフローの中の段を図にして出せるようになったら（いまの archon pack graph は、ワークフロー同士のつながりだけを出す）。組んだ図を外へ出す所（Figure、toStage と、load.ts）は、控えから図を組む物が無くなったとき。
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ElkExtendedEdge, ElkNode } from "../../dev/node_modules/elkjs/lib/elk-api";
import { FIELDS, parts } from "../assemble/assemble";
import { onePage } from "../common/one-page";
import { ARSENAL, KINDS, NAME, PLACE } from "../expand/expand";
import { esc, fields, type Layer, layers, render as renderSpans, spans, type Tag } from "./spans";
import { body, DEFS, type Edge, type Face, FONT, FRAME, type Frame, type Framed, INK, loopTop, measure, PAD, type Point, RETURNS, ROOT, START, type Stage, stageSvg, text, width } from "./stage";
import { STYLE } from "./style";

export const FLOWS = "docs/flows"; // 図と位置の控えの置き場。SVG、HTML、JSON は全部ここで作るので、ワークフローの無い物は消す（ほかのファイルには触らない）
export const flowFile = (workflow: string, ext: "svg" | "html" | "json") => `${FLOWS}/${workflow}.${ext}`; // ワークフロー 1 本の、図と控えのファイル

// ワークフローかステップの YAML 1 枚のうち、読む所。inputs は、入力の名前と宣言（default は、渡されなかったときの値）。returns は、結果を返すワークフローとステップだけが書く。
type Node = Record<string, unknown> & { id: string; depends_on?: string[]; include?: string; workflow?: string; with?: Record<string, unknown> };
type Doc = { inputs?: Record<string, { default?: unknown } | null>; returns?: string; nodes: Node[] };
// 定義の YAML を 1 枚読む。file は、repo の根からのパス。ワークフローとステップの置き場のパスは、ここだけで組む。
const readYaml = <T>(repo: string, file: string): T => Bun.YAML.parse(readFileSync(join(repo, file), "utf8")) as T;
const readDoc = (repo: string, file: string) => readYaml<Doc>(repo, file);
export const workflowFile = (name: string) => `${ARSENAL}/${PLACE.workflow}/${name}.yaml`;
export const workflowNames = (repo: string) => readdirSync(join(repo, ARSENAL, PLACE.workflow)).flatMap((file) => file.match(NAME)?.[1] ?? []); // 置き場の、全部のワークフローの名前
const readStep = (repo: string, include: string): Doc => readDoc(repo, `${ARSENAL}/${PLACE.step}/${include}.yaml`);
// AI のノード（prompt: を持つ物）か。
const isAi = (node: Node): node is Node & { prompt: string } => typeof node.prompt === "string";
// ワークフローの YAML が、ステップの入力に渡す値（取り込むノードの with:）のうち、字の値を名前で引く。字でない値（並びなど）は、記号のまま出る。
const stringsOf = (passed: Record<string, unknown>) => (name: string) => (typeof passed[name] === "string" ? passed[name] : undefined);
// 取り込んだステップの中のノードの、記録に出る名前（<箱の id>__<ノードの id>。Archon の文書 reference/workflow-language.md の「Namespacing」）。
const inner = (box: string, id: string) => `${box}__${id}`;
// AI のノードの context: が、前のノードの会話を分岐して続ける形（{ resume: <ノード> }。Archon の文書 reference/workflow-language.md の context）なら、続ける元のノードの、記録に出る名前。
const resumes = (box: string, context: unknown) =>
  typeof context === "object" && context !== null && "resume" in context && typeof context.resume === "string" ? inner(box, context.resume) : undefined;
type Card = { face: Face; w: number; h: number; dialog?: { id: string; html: string } }; // face は描く中身、w と h はカードの幅と、中身が入る最小の高さ。dialog は、HTML 版でカードを押すと開く中身と、その名前
type Aliases = Record<string, Record<string, string>>;
// ワークフローのノードで、図にするキー（と、図にしないと決めたキー）。ほかのキーが来たら、黙って落とさずに止め、ここを広げる。
// 段が動くかを決めるキー。ステップとスクリプトのカードに、YAML の値のまま 1 行ずつ出す（飛ぶことのある段を、図から読めるようにする）。
// 足した訳: 変更を集める段をパスの指定が無いときだけ動かすワークフローと、目を判断の種類で飛ばすワークフローがあり、図から条件が読めないと、いつも動く段に見えた（issue #150、PR #158）。外す条件: 条件の付いた段が無くなったとき。
const GATE = ["when", "trigger_rule"];
// fan_out は、呼んだワークフローの段にだけ図にする（枠の見出しに、何ごとに 1 回ずつ動くかを出す）。足した訳: 変更を世の中の解き方と比べるワークフローが、分野ごとに地図を作るワークフローを呼ぶ（issue #193）。外す条件: fan_out を使うワークフローが無くなったとき。
const KNOWN = new Set(["id", "depends_on", "include", "script", "workflow", "fan_out", "loop_group", "runtime", "timeout", "with", "output_format", ...GATE]);
// 繰り返しの枠の、動くかを決めるキーは、描く所が無いので止める。呼んだワークフローの枠は、見出しに出す（足した訳: 動く条件（when:）の付いた、ほかのワークフローを呼ぶ段がある。issue #222。外す条件: 条件の付いた呼ぶ段が無くなったとき）。
const refuseFramedGate = (name: string, node: Node) => {
  if (node.loop_group !== undefined && GATE.some((key) => node[key] !== undefined))
    throw new Error(`${name} の ${node.id}: 枠の段の、動くかを決めるキー（${GATE.join("、")}）は、図にしていない。engine/figure/figure.ts を広げる`);
};
// 呼んだワークフローの段の fan_out の items（枠の見出しに出す）。ほかの段の fan_out は、描く所が無いので止める。
const eachOf = (name: string, node: Node) => {
  const fan = node.fan_out as { items?: unknown } | undefined;
  if (fan === undefined) return undefined;
  if (typeof node.workflow !== "string") throw new Error(`${name} の ${node.id}: fan_out は、呼んだワークフローの段のほかは図にしていない。engine/figure/figure.ts を広げる`);
  if (typeof fan.items !== "string") throw new Error(`${name} の ${node.id}: fan_out に items が無い`);
  return fan.items;
};
// YAML のキーと値を、図に出す 1 行（key: value。字でない値は JSON）にする。繰り返しの枠の値の行と、カードの条件の行が使う。
const valueLines = (keys: string[], from: Record<string, unknown>) =>
  keys.filter((key) => from[key] !== undefined).map((key) => `${key}: ${typeof from[key] === "string" ? from[key] : JSON.stringify(from[key])}`);
const gateOf = (node: Node) => valueLines(GATE, node);
// 繰り返し（loop_group:）のキー。nodes は枠の中の段に、ほかは枠の見出しの下に、YAML の値のまま出す（抜ける条件、回数の上限、上限に届いたときの扱い、会話の引き継ぎ）。ほかのキーが来たら止める。
const LOOP = ["until_bash", "until", "max_iterations", "on_exhausted", "fresh_context"];
// ステップの AI のノードで、図にするキー（と、図にしないと決めたキー）。ほかのキーが来たら、同じく止める（skills: と plugins: を黙って落とし、渡した道具が図から読めなかった。issue #56）。
const KNOWN_AI = new Set(["id", "depends_on", "context", "model", "allowed_tools", "denied_tools", "skills", "plugins", "systemPrompt", "prompt", "output_type", "output_format"]);

// ---- カードの色と中身 ----
// 部品の置き場（1 段目のフォルダ）ごとの色。tint は札と範囲の薄い地の元の色、deep はその地の上で読める字の色。SVG の札も、開いた文の札も、ここから引く。
const COLOR: Record<(typeof KINDS)[number], { tint: string; deep: string }> = {
  core: { tint: "#0ea5e9", deep: "#0369a1" },
  adapters: { tint: "#8b5cf6", deep: "#6d28d9" },
  flows: { tint: "#f59e0b", deep: "#b45309" },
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
  const lines = valueLines(LOOP, group);
  return { nodes: group.nodes, lines };
}
const cardOf = (face: Face, dialog?: Card["dialog"]): Card => ({ face, ...measure(face), ...(dialog === undefined ? {} : { dialog }) });

// ステップの AI のノードと、部品を並べるスクリプトのノード（with: は、組み立てのコードが返す欄〔FIELDS〕ごとの部品の名前の並びと、ステップへの入力を空にする input）。
type Ai = Node & { prompt: string; model: string; systemPrompt?: string; allowed_tools?: string[]; denied_tools?: string[]; context?: unknown; skills?: string[]; plugins?: string[] };
type Field = (typeof FIELDS)[number];
type Assemble = Node & { script: string; with: Partial<Record<Field, string[]>> & { input?: string } };
// ステップの YAML から、カードにするノードを引く。図にしていない形なら止める。
function stepNodes(step: string, doc: Doc): { ai: Ai; follow: Ai | undefined; assemble: Assemble } {
  // 1 つ目の AI のノードと、続きの問い（同じ会話を続ける 2 つ目の AI のノード。ステップの型が、問いの文のほかを 1 つ目と同じ値にする）。
  const [ai, follow, ...rest] = doc.nodes.filter(isAi) as Ai[];
  if (rest.length > 0) throw new Error(`${step}: AI のノードが 3 つ以上ある。engine/figure/figure.ts を広げる`);
  const assemble = doc.nodes.find((node) => typeof node.script === "string") as Assemble | undefined;
  if (ai === undefined || assemble === undefined) throw new Error(`${step}: AI のノードと、部品を並べるスクリプトのノードが無い`);
  if (assemble.script !== "assemble") throw new Error(`${step}: 部品を並べるスクリプトが ${assemble.script}。図が範囲を出せるのは、組み立てのコード（assemble）だけ。engine/figure/figure.ts を広げる`);
  for (const node of [ai, ...(follow === undefined ? [] : [follow])]) {
    const unknown = Object.keys(node).filter((key) => !KNOWN_AI.has(key));
    if (unknown.length > 0) throw new Error(`${step} の ${node.id}: 図にしていないキー（${unknown.join(", ")}）。engine/figure/figure.ts を広げる`);
  }
  return { ai, follow, assemble };
}
// 続きの問いの文の見出し。部品の並びの見出しと、開いた文の見出しに使う
const followTitle = (follow: Ai) => `${follow.id}.prompt`;
// カードの部品の並び（with: の欄ごと）と、開いた文の範囲の札（部品のパスで引く）。
function materialGroups(step: string, ai: Ai, follow: Ai | undefined, assemble: Assemble) {
  // 部品の並びの見出し。その並びが入る、AI のノードの欄の名前（開いた文の見出しと同じ字）にする。入る先が無ければ、with: の欄の名前のまま。
  const into = (key: string) =>
    (["systemPrompt", "prompt"] as const).find((name) => fields(ai[name] ?? "", assemble.id).includes(key)) ??
    (follow !== undefined && fields(follow.prompt, assemble.id).includes(key) ? followTitle(follow) : key);
  // 部品の札（字と色）。カードの並びと、開いた文の範囲の札が引く。開いた文の札は、部品のパスで引く
  const tags = new Map<string, Tag>();
  const groups = FIELDS.flatMap((key) => {
    const names = assemble.with[key];
    return names === undefined ? [] : [{ key, names }];
  }).map(({ key, names }) => ({
    title: into(key),
    materials: names.map((name) => {
      const [kind = "", ...rest] = name.split("/");
      if (!(KINDS as readonly string[]).includes(kind)) throw new Error(`${step}: 部品 ${name} の置き場（${kind}）が engine/expand/expand.ts の KINDS に無い`);
      const known = kind as (typeof KINDS)[number];
      tags.set(name, { label: name, color: COLOR[known].tint, deep: COLOR[known].deep });
      return { label: known, color: COLOR[known].tint, deep: COLOR[known].deep, name: rest.join("/") };
    }),
  }));
  return { groups, tags };
}
// AI に渡る文 1 本の HTML。スクリプトの出力（$<id>.output.<欄>）は、動かした結果で埋め、部品ごとの範囲に分けて出す。ほかの $ の記号は、動かすときに入る値なので、置き札にする。
// 範囲の並べ方と HTML の形は、spans.ts にある。ここは、組み立てのコードの返す範囲と、札の字と色を渡すだけ。
function fillText(step: string, template: string, assemble: Assemble, tags: Map<string, Tag>, repo: string, passed: Record<string, unknown>): string {
  try {
    // 組み立てのコードが返す欄（FIELDS）のうち、with: に並びのある欄だけが、範囲を持つ
    const list = spans(
      template,
      assemble.id,
      (field) => {
        const names = (FIELDS as readonly string[]).includes(field) ? assemble.with[field as Field] : undefined;
        return names === undefined ? undefined : parts(repo, names);
      },
      stringsOf(passed),
    );
    const tag = (path: string) => {
      const found = tags.get(path);
      if (found === undefined) throw new Error(`部品 ${path} の札が無い`); // 範囲の部品は with: の物なので、起きない
      return found;
    };
    return renderSpans(list, tag, { label: "step YAML", color: INK.faint, deep: INK.muted }, { label: "workflow YAML", color: INK.muted, deep: INK.muted });
  } catch (error) {
    throw new Error(`${step}: ${error instanceof Error ? error.message : error}`);
  }
}

// ステップのカード。AI のノード（prompt: を持つ物）と、その前に部品を並べるスクリプトのノードを、1 枚のカード（描く中身の Face）にする。
// AI に渡る文は、組み立てのコードを呼んで作る。repo は、部品を読む根（置き場の arsenal/）。passed は、ワークフローの YAML が、このステップの入力に渡す値（取り込むノードの with:）。
function stepCard(id: string, step: string, doc: Doc, aliases: Aliases, repo: string, passed: Record<string, unknown>, gate: string[]): Card {
  const { ai, follow, assemble } = stepNodes(step, doc);
  const { groups, tags } = materialGroups(step, ai, follow, assemble);
  const alias = aliases[ai.model];
  if (alias === undefined) throw new Error(`${step}: モデルの別名 ${ai.model} が ${ARSENAL}/aliases.yaml に無い`);
  const model = `${alias.model} · effort ${alias.effort ?? "-"}`;
  const detail = [`model: ${ai.model}`, ...(ai.context === "fresh" ? ["context: fresh"] : []), ...(follow === undefined ? [] : [`${follow.id}: resume`])].join("  ·  ");
  // 渡す道具（使えるツール、スキル、プラグイン）。YAML の値をそのまま、AI の箱の中に、札を付けた行で出す（ツールは 1 行にまとめ、スキルとプラグインは 1 つ 1 行）。書いていない物の行は出さない。
  const allowed = ai.allowed_tools ?? [];
  const tools = [
    ...(allowed.length === 0 ? [] : [{ label: "allowed_tools", name: allowed.join(" / ") }]),
    ...(ai.denied_tools ?? []).map((name) => ({ label: "denied_tools", name })),
    ...(ai.skills ?? []).map((name) => ({ label: "skills", name })),
    ...(ai.plugins ?? []).map((name) => ({ label: "plugins", name })),
  ];
  const fill = (template: string) => fillText(step, template, assemble, tags, repo, passed);
  const shown = [...(ai.systemPrompt === undefined ? [] : [["systemPrompt", ai.systemPrompt]]), ["prompt", ai.prompt], ...(follow === undefined ? [] : [[followTitle(follow), follow.prompt]])] as [
    string,
    string,
  ][];
  const body = shown.map(([key, template]) => `<h3>${key}</h3>\n<div class="text">${fill(template)}</div>`).join("\n");
  const head = `<header><h2>${esc(id)}<small>include: ${esc(step)}</small></h2><form method="dialog"><button type="button" class="close" data-go="-1" title="Previous step (←)" aria-label="Previous step">‹</button><button type="button" class="close" data-go="1" title="Next step (→)" aria-label="Next step">›</button><button type="submit" class="close" aria-label="Close">×</button></form></header>`;
  const name = esc(`step-${id}`); // id の字をそのまま使う（/ を替えると、別の id と重なりうる）
  const face: Face = {
    kind: "step",
    id,
    step,
    gate,
    groups,
    model,
    detail,
    tools,
  };
  return cardOf(face, {
    id: name,
    html: `<dialog id="${name}">\n${head}\n<section tabindex="-1">\n<p class="legend">Each block's tag on the right names its source: a file in arsenal/prompts/, the step YAML or the workflow YAML.<br><mark>$…</mark> is a value filled in at run time.</p>\n${body}\n</section>\n</dialog>`,
  });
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
type Box = { id: string; x: number; y: number; h: number; card: Card; work?: Work }; // カード 1 枚。幅は card.w。h は配置で決まった高さ（同じ段で揃えて伸ばすと、card.h より高い）
export type Figure = { workflow: string; w: number; h: number; frames: Frame[]; boxes: Box[]; edges: Edge[] }; // 枠と箱の並びは、YAML に書いた順（呼んだワークフローの中の物は、枠の位置に入る。入口と返す物の札は最後）
type Spot = { id: string; x: number; y: number; w: number; h: number }; // 箱 1 つの位置と大きさ
// 箱の、動かしたときの形。図の上に重ねる物が、実行の記録を箱に結び、AI に渡った文を実行の値で埋めるのに使う。図の本体のワークフローのノードの箱と、その中の枠（繰り返しと、呼んだワークフロー。枠の中の枠も、深さを問わず）の中の箱にだけ付く（入口と返す物の札には無い）。
// nodes は、記録に出るノード（取り込んだステップの中のノードの名前は inner の形。繰り返しの中のノードは、その前に、外の繰り返しから順の <繰り返しの id>. が付く。検証 47）と、AI のノードなら、渡す文（system は systemPrompt）。
// resumes は、前のノードの会話を分岐して続ける AI のノード（context: { resume: <ノード> }）の、続ける元のノードの記録に出る名前。
// exit は、箱の済みと出力を決めるノードの名前（取り込んだステップなら returns のノード。returns が無ければ、最後のノード）。種類（AI のステップかスクリプトか）と依存は、使う側が nodes と、箱どうしの線から出す。
// loop は、枠の中の箱の、いちばん内の枠（繰り返しか、呼んだワークフロー）の id（入れ子なら <外の id>/<内の id>）。呼んだワークフローの枠は、呼んだ先の実行の 1 つずつを、繰り返しの 1 回と同じく、枠の回として並べる（engine/replay/timeline.ts の頭）。
export type Work = { exit: string; loop?: string; nodes: { name: string; ai?: { system?: Chunk[]; prompt: Chunk[]; resumes?: string } }[] };
// AI に渡る文の、ひと続き。text は、定義に書いた字。ほかは $ の記号（ref）で、値の出どころを付ける: node は、記録のノードの出力（path は、出力の JSON の中の欄の道）。
// node の prev は、繰り返しの中で、前の回の node の出力を指す記号（$LOOP_PREV.<ノード>.output…）。
// input は、実行に渡す入力の名前。value は、定義が決めた値（入力の既定の値か、ワークフローがステップの入力に渡す、字でない値。無ければ undefined）。出どころの無い記号（$ARTIFACTS_DIR など、Archon が動かすときに入れる値）は、value が undefined。
export type Chunk = { text: string } | { ref: string; node: string; path: string[]; prev?: true } | { ref: string; input?: string; value: unknown };

// カードの段 1 つを済ませるノード。exit は、その記録に出る名前。step は、取り込んだステップの YAML（スクリプトの段には無い）。
type Final = { node: Node; exit: string; step?: Doc };
// 組み立ての途中の物。compose が作り、段を足す関数（addWorkflow と placeNodes と、その下）が書き足す。edges は、線の元と先の箱の id。
type Composing = {
  repo: string;
  aliases: Aliases;
  cards: Map<string, Card>;
  frames: Map<string, Framed>; // 枠の id と、枠の中身
  loops: Map<string, Map<string, Final>>; // 繰り返しの枠の id と、その中のカードの段ごとの済ませるノード（placeNodes の finals）
  calls: Map<string, { doc: Doc; finals: Map<string, Final> }>; // 呼んだワークフローの枠の id と、そのワークフローの YAML と、その段ごとの済ませるノード
  steps: ElkNode[]; // ステップのカードの箱（呼んだワークフローの中の物も）。配置の後で、同じ段の物の高さを揃える
  edges: [string, string][];
};
// 1 本のワークフローの段を足し、その YAML と、入口の段と、親へ返す段（returns）と、カードの段ごとの済ませるノード（finals）を返す。呼んだワークフローは、枠の中に同じく足す。
function addWorkflow(ctx: Composing, name: string, prefix: string, calling: string[]): { doc: Doc; nodes: ElkNode[]; entries: string[]; exit?: string; finals: Map<string, Final> } {
  if (calling.includes(name)) throw new Error(`${[...calling, name].join(" → ")}: ワークフローの呼び出しが輪になっている`);
  const file = workflowFile(name);
  if (!existsSync(join(ctx.repo, file))) throw new Error(`${calling.at(-1)}: 呼んだワークフロー ${name}（${file}）が無い`);
  const doc = readDoc(ctx.repo, file);
  const placed = placeNodes(ctx, name, doc.nodes, prefix, calling);
  return { ...placed, doc, exit: doc.returns === undefined ? undefined : placed.exit(doc.returns, "returns") };
}
// 段の並び（ワークフローの nodes か、繰り返しの中の nodes）を箱にし、並びの中の depends_on を線にする。name は、止める文に出すワークフローの名前。
// finals は、カードの段の id と、その段を済ませるノードの、記録に出る名前（exit）と、取り込んだステップの YAML。Work と、ワークフローの値の中の出力の記号の両方が引く
function placeNodes(ctx: Composing, name: string, list: Node[], prefix: string, calling: string[]) {
  const nodes: ElkNode[] = [];
  const exits: Record<string, string> = {}; // 段の id と、そこから線が出る箱。箱に入る線は、いつもその段の箱（prefix + id）に入る
  const finals = new Map<string, Final>();
  for (const node of list) {
    const id = `${prefix}${node.id}`;
    const unknown = Object.keys(node).filter((key) => !KNOWN.has(key));
    if (unknown.length > 0) throw new Error(`${name} の ${node.id}: 図にしていないキー（${unknown.join(", ")}）。engine/figure/figure.ts を広げる`);
    refuseFramedGate(name, node);
    const each = eachOf(name, node);
    if (typeof node.workflow === "string") {
      const called = placeCall(ctx, id, node.workflow, name, calling, each, gateOf(node));
      nodes.push(called.box);
      exits[node.id] = called.exit;
    } else if (node.loop_group !== undefined) {
      nodes.push(placeLoop(ctx, id, node, name, calling));
      exits[node.id] = id;
    } else {
      const { box, final } = placeCard(ctx, id, node, name);
      finals.set(node.id, final);
      nodes.push(box);
      exits[node.id] = id;
    }
  }
  const exit = (from: string, of: string) => {
    const found = exits[from];
    if (found === undefined) throw new Error(`${name}: ${of} の ${from} が無い`);
    return found;
  };
  for (const node of list) for (const from of node.depends_on ?? []) ctx.edges.push([exit(from, "depends_on"), `${prefix}${node.id}`]);
  const entries = list.filter((node) => (node.depends_on ?? []).length === 0).map((node) => `${prefix}${node.id}`);
  return { nodes, entries, exit, finals };
}
// 呼んだワークフロー（workflow）の段を、枠にして足す。返すのは、枠の箱と、線が出る箱。
function placeCall(ctx: Composing, id: string, workflow: string, name: string, calling: string[], each: string | undefined, gate: string[]): { box: ElkNode; exit: string } {
  const called = addWorkflow(ctx, workflow, `${id}/`, [...calling, name]);
  ctx.frames.set(id, { kind: "workflow", workflow, ...(each === undefined ? {} : { each }), ...(gate.length === 0 ? {} : { gate }) });
  ctx.calls.set(id, { doc: called.doc, finals: called.finals });
  const box = { id, children: called.nodes, layoutOptions: { ...LAYOUT, "elk.padding": padding(FRAME.top) } }; // 間隔の設定は子の箱に引き継がれないので、枠にも渡す
  return { box, exit: called.exit ?? id }; // 親から読めるのは、呼んだワークフローの returns だけなので、線はそこから出す。returns が無ければ、枠から出す
}
// 繰り返しの段を、枠にして足す。返すのは、枠の箱。
function placeLoop(ctx: Composing, id: string, node: Node, name: string, calling: string[]): ElkNode {
  const group = loopSpec(`${name} の ${node.id}`, node.loop_group);
  const looped = placeNodes(ctx, name, group.nodes, `${id}/`, calling);
  const lines = group.lines;
  ctx.frames.set(id, { kind: "loop", loop: lines });
  ctx.loops.set(id, looped.finals);
  // 中の段は外の段を depends_on に書けない（Archon の文書 guides/loop-nodes.md の「sealed」）ので、外からの線は枠に入れ、外への線は枠から出す（外が $<id>.output で読むのは最後の回の出力で、出力の札で集めて読めば全部の回の出力）。
  const wide = Math.max(...lines.map((line) => width(line, 10.5))) + FRAME.side * 2 + LOOP_ARROW;
  return {
    id,
    children: looped.nodes,
    layoutOptions: {
      ...LAYOUT,
      "elk.padding": padding(loopTop(lines) + LOOP_GAP, FRAME.side + LOOP_ARROW / 2),
      "elk.nodeSize.constraints": "MINIMUM_SIZE",
      "elk.nodeSize.minimum": `(${wide},0)`,
    },
  };
}
// ステップかスクリプトの段を、カードにして足す。返すのは、カードの箱と、段を済ませるノード。
function placeCard(ctx: Composing, id: string, node: Node, name: string): { box: ElkNode; final: Final } {
  let card: Card;
  let final: Final;
  if (typeof node.include === "string") {
    const step = readStep(ctx.repo, node.include);
    card = stepCard(id, node.include, step, ctx.aliases, join(ctx.repo, ARSENAL), (node.with ?? {}) as Record<string, unknown>, gateOf(node));
    const exit = step.returns ?? step.nodes.at(-1)?.id;
    if (exit === undefined || !step.nodes.some((n) => n.id === exit)) throw new Error(`${name} の ${node.id}: 取り込んだ ${node.include} に、返すノード（${exit ?? "最後のノード"}）が無い`);
    final = { node, exit: inner(node.id, exit), step };
  } else if (typeof node.script === "string") {
    card = cardOf({ kind: "script", id, line: `script: ${node.script}`, gate: gateOf(node) });
    final = { node, exit: node.id };
  } else throw new Error(`${name} の ${node.id}: 図にしていない種類のノード。engine/figure/figure.ts を広げる`);
  ctx.cards.set(id, card);
  const box: ElkNode = { id, width: card.w, height: card.h };
  if (typeof node.include === "string") ctx.steps.push(box);
  return { box, final };
}
// 文の層 1 つを、ひと続き（Chunk）にする。記号の出どころは、ステップの文の記号なら、そのステップの中のノードの出力か、ステップの入力（渡されなければ、ステップの既定の値）。
// ステップの入力に、ワークフローが渡す値の中の記号は、ワークフローのノードの出力（取り込んだステップなら、その出力を返すノード）か、実行に渡す入力（渡されなければ、ワークフローの既定の値）。
// 繰り返しの中のノードの、記録に出る名前の頭（外の繰り返しから順の <繰り返しの id>.。Archon の文書 reference/cli.md の workflow runs と workflow get。入れ子の形は検証 47）と、同じ繰り返しの中の段ごとの済ませるノードと、
// 外の繰り返し（outer。いちばん外の繰り返しには無い）。図の本体の段には無い。
// 呼んだワークフローの枠も、同じ形で表す（頭は <枠の id>.）。top は、その枠か、それを囲む呼んだワークフローの YAML と段ごとの済ませるノード（枠の中の段の文の記号は、そのワークフローの物で埋める）。
type Within = { prefix: string; finals: Map<string, Final>; outer?: Within; top?: { doc: Doc; finals: Map<string, Final> } };
// 段の中のノードの、記録に出る名前（繰り返しの中なら、頭を付ける）
const recorded = (x: string, loop?: Within) => `${loop?.prefix ?? ""}${x}`;
// node と passed と step は、カードの段の定義と、その段の with: と、取り込んだステップの YAML。doc と finals は、図の本体のワークフローの YAML と、その段ごとの済ませるノード。
// 繰り返しの中の段（loop）では、記録に出る名前に頭を付け、同じ繰り返しの段を指す記号は、その段の済ませるノードにする（ほかの段は、図の本体の段）。
function chunkOf(layer: Layer, node: Node, passed: Record<string, unknown>, step: Doc | undefined, doc: Doc, finals: Map<string, Final>, loop?: Within): Chunk {
  if (layer.from !== "input") return { text: layer.text };
  const { at } = layer;
  const { ref } = at;
  if ("node" in at && (layer.within === "workflow" || at.prev !== undefined))
    return { ref, node: stepExit(at.node, finals, loop), path: at.path, ...(at.prev === undefined ? {} : { prev: true as const }) };
  if ("node" in at) return { ref, node: recorded(inner(node.id, at.node), loop), path: at.path };
  if (layer.within === "workflow") return at.input === undefined ? { ref, value: undefined } : { ref, input: at.input, value: doc.inputs?.[at.input]?.default };
  return { ref, value: at.input === undefined ? undefined : passed[at.input] !== undefined ? passed[at.input] : step?.inputs?.[at.input]?.default };
}
// ワークフローの段 id を済ませるノードの、記録に出る名前。繰り返しの中の段（loop）からは、同じ繰り返しの段を先に探し、無ければ外の繰り返しへ順に探す。段が無ければ、id のまま
function stepExit(id: string, finals: Map<string, Final>, loop?: Within): string {
  const sibling = loop?.finals.get(id);
  if (sibling !== undefined) return recorded(sibling.exit, loop);
  return loop?.outer !== undefined ? stepExit(id, finals, loop.outer) : (finals.get(id)?.exit ?? id);
}
// カードの段 1 つの、動かしたときの形（Work）。後の段を指す記号もあるので、段を全部足してから作る。loop は、繰り返しの中の段のときの、その繰り返し。
function workOf({ node, exit, step }: Final, doc: Doc, finals: Map<string, Final>, loop?: Within): Work {
  const passed = node.with ?? {};
  const named = (x: string) => recorded(x, loop);
  const chunks = (template: string): Chunk[] => layers(template, stringsOf(passed)).map((layer) => chunkOf(layer, node, passed, step, doc, finals, loop));
  const own =
    step === undefined
      ? [{ name: named(node.id) }]
      : step.nodes.map((n) => {
          const from = resumes(node.id, n.context);
          return {
            name: named(inner(node.id, n.id)),
            ...(isAi(n)
              ? { ai: { ...(typeof n.systemPrompt === "string" ? { system: chunks(n.systemPrompt) } : {}), prompt: chunks(n.prompt), ...(from === undefined ? {} : { resumes: named(from) }) } }
              : {}),
          };
        });
  return { exit: named(exit), nodes: own };
}

// 図の本体のワークフローのノードの箱と、その中の枠（繰り返しと、呼んだワークフロー）の中の箱ごとの、動かしたときの形（Work）。枠の入れ子は、外の枠へ再帰でたどる（深さで分けない）。
// 呼んだワークフローの中の箱の名前は、呼んだ先の実行の記録に出る名前に、呼んだ枠の id と . を頭に付けた物にする（再生が、呼んだ先の実行の記録を、その頭を付けて並べる。engine/replay/timeline.ts の頭）。
// 呼んだワークフローの中の段の文の記号は、そのワークフローの YAML と段で埋める。doc と finals は、図の本体のワークフローの YAML と、その段ごとの済ませるノード。
function worksOf(ctx: Composing, doc: Doc, finals: Map<string, Final>): Map<string, Work> {
  const works = new Map<string, Work>();
  for (const [id, final] of finals) works.set(id, workOf(final, doc, finals));
  const within = (group: string): Within | undefined => {
    const prefix = `${group.replaceAll("/", ".")}.`;
    const call = ctx.calls.get(group);
    if (call !== undefined) return { prefix, finals: call.finals, top: call };
    const looped = ctx.loops.get(group);
    if (looped === undefined) return undefined; // 図の本体
    const parent = group.split("/").slice(0, -1).join("/");
    const outer = parent === "" ? undefined : within(parent);
    return { prefix, finals: looped, ...(outer === undefined ? {} : { outer, top: outer.top }) };
  };
  for (const group of [...ctx.calls.keys(), ...ctx.loops.keys()]) {
    const frame = within(group);
    if (frame === undefined) continue;
    const top = frame.top ?? { doc, finals };
    for (const [id, final] of frame.finals) works.set(`${group}/${id}`, { ...workOf(final, top.doc, top.finals, frame), loop: group });
  }
  return works;
}

// repo のワークフロー 1 本の、カードと、配置の道具に渡す箱と線（位置はまだ無い）。
// ワークフローとステップの YAML に、図にしていないキーや、無い物の名指しがあれば、止める。
export function compose(repo: string, workflow: string): { cards: Map<string, Card>; frames: Map<string, Framed>; steps: ElkNode[]; laid: ElkNode; works: Map<string, Work> } {
  const aliases = readYaml<{ aliases: Aliases }>(repo, `${ARSENAL}/aliases.yaml`).aliases;
  const ctx: Composing = { repo, aliases, cards: new Map(), frames: new Map(), loops: new Map(), calls: new Map(), steps: [], edges: [] };
  const { cards, frames, steps, edges } = ctx;
  const top = addWorkflow(ctx, workflow, "", []);
  const { doc, finals } = top;
  const works = worksOf(ctx, doc, finals);
  // 入力と、返す物のラベル。返す物は、returns を書いたワークフローにだけ出す。
  // 頭の札は `start`。線は、前を待たずに動き出す段へ引く（入力の値の行き先ではない。値をどの段が使うかは、段の開いた文に $INPUTS.<名前> で出る）。入力の名前は、札に添える。
  const inputs = Object.keys(doc.inputs ?? {});
  const ends: [string, Card][] = [[START, cardOf({ kind: "pill", label: ["start", ...(inputs.length === 0 ? [] : [`inputs: ${inputs.join(" ")}`])].join("  ·  ") })]];
  for (const entry of top.entries) edges.push([START, entry]);
  if (top.exit !== undefined) {
    ends.push([RETURNS, cardOf({ kind: "pill", label: `returns: ${doc.returns}` })]);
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
  const at = new Map<string, Spot>();
  const walk = (node: ElkNode, from: Point) => {
    for (const child of node.children ?? []) {
      const p = { x: from.x + (child.x ?? 0), y: from.y + (child.y ?? 0) };
      at.set(child.id, { id: child.id, x: p.x, y: p.y, w: child.width ?? 0, h: child.height ?? 0 });
      walk(child, p);
    }
  };
  walk(graph, root);
  const edges = (graph.edges ?? []).flatMap((edge) => {
    const container = edge.container ?? "root"; // container が無い線は、根に置いた線
    const base = container === "root" ? root : at.get(container);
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

// 組んだ位置の控え（docs/flows/<名前>.json）。組んだ図から、カードの中身を除き、箱の幅を足した物。fix が書き、check が作り直して比べ、load.ts が読む（置く訳と外す条件は load.ts の頭）。
export type Placed = Omit<Figure, "boxes"> & { boxes: Spot[] };
// 組んだ図から、箱のカードの中身を除き、幅を足す（控えに書く形）。
export const toPlaced = (figure: Figure): Placed => ({ ...figure, boxes: figure.boxes.map(({ id, x, y, h, card }) => ({ id, x, y, w: card.w, h })) });
const placed = (figure: Figure): string => `${JSON.stringify(toPlaced(figure), null, 2)}\n`;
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
    `<title>${esc(`${workflow} flow (generated from the YAML by engine/figure/figure.ts; do not edit by hand)`)}</title>`,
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
      '<html lang="en">',
      `<head><meta charset="utf-8"><title>${esc(workflow)} flow</title>`,
      `<style>${CSS}</style></head>`,
      "<body>",
      `<!-- ${flowFile(workflow, "html")} は、engine/figure/figure.ts が YAML から作る。手で直さない。 -->`,
      `<header class="top"><div><p>WORKFLOW</p><h1>${esc(workflow)}</h1></div></header>`,
      `<main id="stage">\n${stageSvg(stage)}\n</main>`,
      '<div class="zoom" title="Drag or scroll to move · Ctrl or ⌘ and scroll to zoom"><button type="button" class="z" data-zoom="out" aria-label="Zoom out">−</button><button type="button" class="z" data-zoom="fit">Fit</button><button type="button" class="z" data-zoom="one" title="Back to 100%">100%</button><button type="button" class="z" data-zoom="in" aria-label="Zoom in">＋</button><span>Drag to move · Fit shows the whole flow · Click a card to open its text</span></div>',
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
  const want = new Map<string, string>();
  for (const name of workflowNames(repo)) {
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
      `${files.join(", ")}: error[placement-matches-yaml]: 流れの図の位置の控えが、ワークフローの YAML（取り込んだステップ、部品、arsenal/aliases.yaml を含む）から組んだ図と合わない。理由: 配置の道具の無い所で図を組むときは、位置を控えから読むので、古い控えは図を誤って見せる。`,
    );
    console.error(" = 直し方: bun run --cwd dev fix で作り直し、控えを commit する。控えは手で直さない。");
    process.exitCode = 1;
  } else if (!check) for (const file of files) console.log(`書いた: ${file}`);
}
