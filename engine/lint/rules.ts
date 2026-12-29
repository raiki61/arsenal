// リポジトリの検査。定義は、下の rules の配列だけに書く。例外は、検査そのものが調べられない場合の報告（調べる場所が git の管理下にない、ファイルを読めない）で、末尾の check と、check が呼ぶ関数に書いてある。
// 使い方: bun engine/lint/rules.ts（どこから実行しても、このリポジトリのルートを調べる）。手元では bun run --cwd dev check が呼ぶ。
// 読むのは、tests/ を除く置き場（arsenal/）と、engine/ である。tests/ からは、試しの答えの語（下の「部品の写しと、試しの答えの語」）と、ワークフローのフィクスチャの、ワークフローを呼ぶ段の差し替えの値（stubs-have-returned-fields）だけを読む。置き場のフォルダの名前は、展開（engine/expand/expand.ts の ARSENAL と PLACE）から引く。
// ここのステップの型（stepForm）を読むのは、ひな形（engine/scaffold/new-step.ts）だけである。
//
// 定義に書くこと（理由は docs/rules.md の「検査の書き方」）
//   message  何に違反したかと、理由（1 行）
//   note     直し方（1 行）
//   fact     根拠にした事実。実際に何が起きたか（docs/rules.md の「実際に困った事実があるときだけ足す」）
//   premise  前提。何が起きたら、この検査を外せるか
//   added    入れた日
//
// 検査の形は 4 つだけにする。足す前に、この 4 つで書けないかを調べる。
//   allow    そのディレクトリに置いてよいファイルの形を決め、それ以外を失敗させる
//   forbid   ファイルの全文に、その語が出たら失敗させる（語は、検査のたびに、git が管理するファイルから作ってもよい）
//   maxLines 行数の上限（per: "dir" は合計、"file" は 1 本ごと）
//   yaml     YAML を解釈した後の構造を調べ、違いを 1 つずつ返す（docs/rules.md の「検査の書き方」）
// forbid が全文を見るのは、構文の種類（識別子、文字列、コメントなど）を並べて見る形だと、
// 並べ忘れた種類の書き方がすり抜けるためである。構文を見る道具を使っていたときに、実際に起きた。
import { lstatSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { isObj } from "../common/json";
import { ARSENAL, PLACE } from "../expand/expand";
import { layers } from "../figure/spans";

type Meta = { id: string; message: string; note: string; fact: string; premise: string; added: string };
type Read = (file: string) => string | undefined; // 読めないファイルは、cannot-check を出して undefined を返す
// 形は、1 つの定義に 1 つだけ書ける。2 つ書くと、片方が調べられないままになるので、型で止める。
type Shape =
  | { allow: RegExp; files?: never; forbid?: never; maxLines?: never; yaml?: never }
  // forbid を関数で書くと、検査のたびに、git が管理するファイルの一覧と中身から語を作る。undefined なら調べない。
  | { files: RegExp; forbid: RegExp | ((files: string[], read: Read) => RegExp | undefined); allow?: never; maxLines?: never; yaml?: never }
  | { files: RegExp; maxLines: number; per: "dir" | "file"; allow?: never; forbid?: never; yaml?: never }
  // has は、git が管理するファイルが在るか（パスはリポジトリの根から）。返すのは「場所: 違い」の並び。
  // load は、git が管理する YAML のファイルを読んで返す（無い、読めないときは undefined）。
  | { files: RegExp; yaml: (doc: unknown, file: string, has: (path: string) => boolean, load: (path: string) => unknown) => string[]; allow?: never; forbid?: never; maxLines?: never };
// dir は、ディレクトリか、ファイル 1 本（そのパスと同じファイルだけを調べる）。
export type Rule = Meta & { dir: string } & Shape;

const added = "2026-12-06";
const addedForLayout = "2026-12-08"; // 置き場を分けたとき（issue #23）
const inPlace = (path: string) => `${ARSENAL}/${path}`;
const ALIASES = inPlace("aliases.yaml");
const notSplit = "ファイルを分けても、合計で数える。行を詰めて通さない。";
const SOURCE = /(?<!\.test)\.ts$/; // 行数は、テストを除いて数える

const configDir = (dir: string): Rule => ({
  id: "config-dir-not-set",
  dir,
  files: /./,
  forbid: /CLAUDE_CONFIG_DIR/,
  message:
    "ワークフローと、そこから呼ぶスクリプトに、Claude Code の設定フォルダの指定（CLAUDE_CONFIG_DIR）がある。理由: 設定フォルダは呼び出し元が決める。arsenal の中で替えると、呼び出し元のログインが AI のノードから見えなくなる。",
  note: "直し方: この記述を消す。設定フォルダは呼び出し元が決め、arsenal の中では替えない（docs/specs/launch.md の「環境変数、向け直す場所、展開」）。",
  fact: "起動スクリプトが設定フォルダを専用の場所に向け直していたときは、呼び出し元のログインが使えず、認証を渡す仕組みを arsenal が持つことになった（docs/design.md の「呼び出し元の層と arsenal の層」の、分ける理由）。",
  premise: "Claude Code が、設定とログインを別の場所に持つようになったら見直す。",
  added,
});

// script: から呼ぶコードの置き場。組み立てのコード（engine/assemble/）と、スクリプト（arsenal/scripts/）。
// どちらも、展開で同じ所（.shared/scripts/）へ写るので、同じ検査をかける。
// 検査の名前の script-node は、Archon のスクリプトのノード（script:）が動かすコードを指す。
// テスト（*.test.ts）も、展開で一緒に写るが、Archon が動かすのは script: に書いた物だけなので、
// 行数と外部のパッケージの検査は、テストを数えない（SOURCE）。テストは bun:test を読み込む。
const SCRIPT_DIRS = ["engine/assemble", inPlace("scripts")];

const codeIsTypescript = (dir: string): Rule => ({
  id: "code-is-typescript",
  dir,
  // YAML は、Archon に渡す設定のうち、仕組みの側の 1 本だけ（別名は、arsenal/aliases.yaml）。
  // HTML と CSS は、再生のページの見る側の殻（engine/replay/template/ の index.html と style.css）だけ。殻はコードではなく、行数と外部のパッケージの検査が見る物を持たない。殻の HTML にスクリプトを書かないことは、書き出す 1 枚を engine/replay/page.test.ts が見る。
  allow: /\.ts$|^engine\/launch\/archon-config\.yaml$|^engine\/replay\/template\/(?:index\.html|style\.css)$/,
  message: `${dir}/ に、TypeScript 以外のファイル（Archon に渡す設定のうち、仕組みの側の YAML と、再生のページの殻の HTML と CSS を除く）がある。理由: コードの検査（行数、外部のパッケージの読み込み）は、TypeScript だけを見る。ほかの言語で書くと、検査をすり抜ける。`,
  note: "直し方: コードは .ts で書く。再生のページの殻（engine/replay/template/ の index.html と style.css）は、その形のまま置いてよい。",
  fact: "この検査を構文の道具で書いていたとき、道具が見ない書き方が、検査をすり抜けた（検査を入れた PR のレビューで見つかった）。",
  premise: "コードの検査を、ほかの言語にも広げたら外せる。",
  added,
});

const noPackages = (dir: string): Rule => ({
  id: "script-node-no-packages",
  dir,
  files: SOURCE,
  forbid: /(?:\bfrom|\bimport|\brequire)\s*\(?\s*["'`](?!node:|archon:|\.\/(?!\.\.))/,
  message: `${dir}/ が、外部のパッケージを読み込んでいる。理由: 展開先にも、Archon が写すコピーにも node_modules は無く、対象のリポジトリによって実行時に失敗する。`,
  note: `直し方: 標準の機能（node: で始まる物）と、${dir}/ の中のファイルだけで書く。Archon が渡す archon:script は使ってよい（Archon の文書の guides/script-nodes.md）。`,
  fact: "外部のパッケージが解決できるかは、bun の自動の導入と、作業の対象のリポジトリの側の bun の設定に左右され、対象によって失敗した（docs/trials.md の検証 11）。",
  premise: "Archon が、パックの依存のパッケージを入れるようになったら外せる。",
  added: addedForLayout,
});

// 行数の上限は、置き場ごとに分ける。組み立てのコードは 40 行、スクリプトは 120 行（オーナーの判断。PR #95）。
// 40 の元にした事実（issue #23）は、組み立てのコードが判断を持って育った物である。スクリプトは、判断を置く場所（docs/rules.md の「ワークフローと、仕組みのコードには、つなぐ処理だけを置く」）で、
// 40 行のままでは、読み手が 1 つしかない共有のファイルが増えた。関数の大きさは、Biome の関数ごとの検査が守るので、
// スクリプトの上限は、1 本に役目を 2 つ詰めるのを止める天井として残す。120 は、分けた時点のいちばん長いスクリプトに余裕を足した値。
// 見直す時: 役目が 1 つのままで 120 を超えるスクリプトが要ったとき、または、120 の下で役目を 2 つ持つスクリプトが見つかったとき（そのときは、形で守る検査を考える）。
const thin: Record<string, { lines: number; why: string; fix: string; fact: string; added: string }> = {
  "engine/assemble": {
    lines: 40,
    why: "AI への文の組み立てに判断や整形が入ると、プロンプトを読んでも AI に渡る物が分からなくなる。",
    fix: `AI への文に関わる判断は、部品（${inPlace(PLACE.material)}/）か Archon の機能に移す。役目が 2 つあるなら、スクリプトを分ける。`,
    fact: "arsenal の前の設計で、部品を並べるだけの組み立てが、値の仕分け、確かめ、字数の上限を持って 137 行に育った（issue #23）。",
    added: addedForLayout,
  },
  [inPlace("scripts")]: {
    lines: 120,
    why: "1 本に役目を 2 つ詰めると、ステップやワークフローが、そのスクリプトから何を受け取るかを、読み取れなくなる。",
    fix: "役目が 2 つあるなら、スクリプトを分け、ワークフローのノードを 1 つ足す。",
    fact: "組み立てのコードと同じ 40 行の上限をスクリプトにも掛けていたときは、関数を戻せず、読み手が 1 つしかない共有のファイルが、1 本のワークフローで 5 本できた（PR #95）。",
    added: "2026-12-11",
  },
};
const staysThin = (dir: string): Rule => {
  const entry = thin[dir];
  if (entry === undefined) throw new Error(`script-node-stays-thin: ${dir} に行数の上限が無い（thin に足す）。`);
  const { lines, why, fix, fact, added } = entry;
  return {
    id: "script-node-stays-thin",
    dir,
    files: SOURCE,
    maxLines: lines,
    per: "file",
    message: `${dir}/ の中のコードが、1 本で ${lines} 行を超えた。理由: ステップやワークフローから呼ぶコードは、部品を並べる、合否を判定するなど、1 つの役目だけに保つ。${why}`,
    note: `直し方: ${fix}`,
    fact,
    premise: "ステップやワークフローから呼ぶコードが要らなくなったら外せる。",
    added,
  };
};

// ---- YAML の構造を見る検査 ----
// 決まった形は、許す形を書き、それと違う所を 1 つずつ返す。対応表のキーは、過不足を両方とも違いにする。
// 関数は、その値を調べて違いを返す。並びは、同じ長さで、順に比べる。
// 関数の所は、人が書く所である。ひな形（engine/scaffold/new-step.ts）が置く仮の値を、関数の .blank に持たせる（byHand で作る）。
// 書かなくてよいキーは、関数を optional で包む。無くても違いにせず、ひな形にも置かない。
type Check = ((value: unknown, at: string) => string[]) & { blank: unknown; optional?: true };
const byHand = (placeholder: unknown, of: (value: unknown, at: string) => string[]): Check => Object.assign(of, { blank: placeholder });
const optional = (check: Check): Check => Object.assign((value: unknown, at: string) => check(value, at), { blank: check.blank, optional: true as const });
const isOptional = (form: unknown) => typeof form === "function" && (form as Check).optional === true;
const show = (value: unknown) => JSON.stringify(value);
function differ(form: unknown, value: unknown, at: string): string[] {
  if (typeof form === "function") return (form as Check)(value, at);
  if (Array.isArray(form)) {
    if (!Array.isArray(value) || value.length !== form.length) return [`${at}: ${form.length} 個の並びでない（${show(value)}）`];
    return form.flatMap((item, i) => differ(item, value[i], `${at}.${i}`));
  }
  if (isObj(form)) {
    if (!isObj(value)) return [`${at || "全体"}: キーと値の対応表でない（${show(value)}）`];
    const key = (name: string) => (at === "" ? name : `${at}.${name}`);
    const extra = Object.keys(value)
      .filter((name) => !Object.hasOwn(form, name))
      .map((name) => `${key(name)}: 型に無いキー`);
    return [...extra, ...Object.entries(form).flatMap(([name, item]) => (Object.hasOwn(value, name) ? differ(item, value[name], key(name)) : isOptional(item) ? [] : [`${key(name)}: 無い`]))];
  }
  return Bun.deepEquals(value, form) ? [] : [`${at}: ${show(form)} でない（${show(value)}）`];
}
const string = byHand("TODO", (value, at) => (typeof value === "string" ? [] : [`${at}: 文字列でない（${show(value)}）`]));
const strings = byHand([], (value, at) => (Array.isArray(value) ? value.flatMap((item, i) => string(item, `${at}.${i}`)) : [`${at}: 並びでない（${show(value)}）`]));
// ひな形の output_format は、項目の無い object にする。フィクスチャの AI の答えは、空の対応表（{}）で合う。
const map = byHand({ type: "object", properties: {} }, (value, at) => (isObj(value) ? [] : [`${at}: キーと値の対応表でない（${show(value)}）`]));
const alias = byHand("@TODO", (value, at) => (typeof value === "string" && value.startsWith("@") ? [] : [`${at}: モデルの別名（@ で始まる）でない（${show(value)}）`]));

// fill は、関数の所（人が書く所）の場所の並びで、違いと同じ書き方にする。
export function blank(form: unknown, at = "", fill: string[] = []): { value: unknown; fill: string[] } {
  const place = (name: string) => (at === "" ? name : `${at}.${name}`);
  if (typeof form === "function") {
    // 仮の値の無い関数を黙って飛ばすと、キーの欠けたひな形を作る。
    if (!Object.hasOwn(form, "blank")) throw new Error(`${at || "全体"}: 型の関数に仮の値が無い（byHand で作る）`);
    fill.push(at);
    return { value: structuredClone((form as Check).blank), fill }; // 写す。同じ物を 2 か所に置くと、YAML の参照（&）になる
  }
  if (Array.isArray(form)) return { value: form.map((item, i) => blank(item, place(String(i)), fill).value), fill };
  if (isObj(form))
    return {
      value: Object.fromEntries(
        Object.entries(form)
          .filter(([, item]) => !isOptional(item))
          .map(([name, item]) => [name, blank(item, place(name), fill).value]),
      ),
      fill,
    };
  return { value: form, fill };
}

// 出力の形の正本（置き場の側の 1 枚）。仕組みは、ファイルの場所だけを知り、札の名前と形の中身は知らない。
const OUTPUT_TYPES = inPlace("output-types.yaml");
// 札（output_type）を書いた AI のノードの output_format が、正本の、その札の形と同じかを見る。札を書かないステップは見ない。
function sameOutput(doc: unknown, load: (path: string) => unknown): string[] {
  const run = isObj(doc) && Array.isArray(doc.nodes) ? doc.nodes[1] : undefined;
  if (!isObj(run) || typeof run.output_type !== "string") return [];
  const at = "nodes.1.output_format";
  const types = load(OUTPUT_TYPES);
  if (!isObj(types) || !Object.hasOwn(types, run.output_type)) return [`${at}: 札 ${show(run.output_type)} の形が、${OUTPUT_TYPES} に無い`];
  return Bun.deepEquals(run.output_format, types[run.output_type], true) ? [] : [`${at}: ${OUTPUT_TYPES} の ${show(run.output_type)} の形と同じでない`];
}

// 返す値の欄。required は必ずある欄、declared は形が決めた欄の全部。
// 返す段が include: の段なら、取り込むステップの定義から読む。定義が無ければ null（無い呼び出しは、流れの図の検査が止める）。形が無ければ undefined。
type Returned = { required: string[]; declared: string[] } | null | undefined;
function returnedFields(path: string, load: (path: string) => unknown): Returned {
  const called = load(path);
  if (!isObj(called) || !Array.isArray(called.nodes)) return null;
  const id = isObj(called.returns) ? called.returns.node : called.returns;
  const returned = called.nodes.find((node) => isObj(node) && node.id === id);
  if (isObj(returned) && typeof returned.include === "string") return returnedFields(`${ARSENAL}/${PLACE.step}/${returned.include}.yaml`, load);
  const format = isObj(returned) ? returned.output_format : undefined;
  if (!isObj(format) || !Array.isArray(format.required)) return undefined;
  const required = format.required.map(String);
  return { required, declared: [...new Set([...required, ...Object.keys(isObj(format.properties) ? format.properties : {})])] };
}
const workflowPath = (name: string) => `${ARSENAL}/${PLACE.workflow}/${name}.yaml`;
const noShape = (at: string, name: string) => `${at}: 呼んだ ${name} の返す段に、output_format の required が無く、返す欄を読めない`;
// ワークフローを呼ぶ段（workflow:）ごとに、呼ぶ側が読む欄（$<段>.output.<欄>）を、呼んだワークフローの返す欄と比べる。必ずある欄（required）を読み忘れず、形に無い欄を読まない。
// どの欄があるかは、呼ばれる側の定義から読み、ここには書かない（欄を足すときに、検査を直さない）。
// 欄を 1 つも読まない段と、fan_out の段（出力は子の実行ごとの並び）は見ない。出力の全体（$<段>.output）も読む段は、読み忘れを見ない（全体で全部の欄が届く）。
function readsAllFields(doc: unknown, load: (path: string) => unknown): string[] {
  if (!isObj(doc) || !Array.isArray(doc.nodes)) return [];
  const text = JSON.stringify(doc);
  return doc.nodes.flatMap((node, index) => {
    if (!isObj(node) || typeof node.workflow !== "string" || node.fan_out !== undefined || typeof node.id !== "string") return [];
    const at = `nodes.${index}`;
    const ref = `\\$${node.id.replace(/[-]/g, "\\-")}\\.output`;
    const reads = new Set([...text.matchAll(new RegExp(`${ref}\\.([A-Za-z0-9_]+)`, "g"))].map((match) => match[1]));
    if (reads.size === 0) return [];
    const whole = new RegExp(`${ref}(?![.A-Za-z0-9_-])`).test(text);
    const fields = returnedFields(workflowPath(node.workflow), load);
    if (fields === null) return [];
    if (fields === undefined) return [noShape(at, node.workflow)];
    return [
      ...(whole ? [] : fields.required.filter((field) => !reads.has(field)).map((field) => `${at}: ${node.workflow} が必ず返す欄 ${show(field)} を読んでいない`)),
      ...[...reads].filter((field) => !fields.declared.includes(field)).map((field) => `${at}: ${node.workflow} の返す形に無い欄 ${show(field)} を読んでいる`),
    ];
  });
}

// ステップを取り込むノード（include:）に渡す値は、AI への頼みの文にそのまま入る。
// スクリプトとワークフローを呼ぶノードは、渡した値が AI に届くかが、呼ばれる側をたどらないと分からないので見ない。
function wholeOutputs(nodes: unknown, at = "nodes"): string[] {
  if (!Array.isArray(nodes)) return [];
  return nodes.flatMap((node, index) => {
    if (!isObj(node)) return [];
    const here = `${at}.${index}`;
    if (isObj(node.loop_group)) return wholeOutputs(node.loop_group.nodes, `${here}.loop_group.nodes`);
    if (typeof node.include !== "string") return [];
    return layers(JSON.stringify(node.with ?? {}), () => undefined).flatMap((layer) =>
      layer.from === "input" && "node" in layer.at && layer.at.path.length === 0 ? [`${here}: ノード ${show(node.id)} に ${layer.text} を丸ごと渡している`] : [],
    );
  });
}

// フィクスチャ（arsenal/tests/<ワークフローの置き場>/<名前>/）が、ワークフローを呼ぶ段に差し替えの値（対応表）を置くなら、呼んだワークフローが必ず返す欄を全部持ち、返す形に無い欄を持たないかを見る。
// 欠けた欄は、Archon の workflow test では失敗せずに空になり、つなぎの誤りを見逃すため。差し替えを置かない段（失敗させる例）と、fan_out の段は見ない。
function stubsHaveReturnedFields(doc: unknown, file: string, load: (path: string) => unknown): string[] {
  const workflow = load(workflowPath(file.split("/").at(-2) ?? ""));
  if (!isObj(doc) || !isObj(workflow) || !Array.isArray(workflow.nodes)) return [];
  return workflow.nodes.flatMap((node) => {
    if (!isObj(node) || typeof node.workflow !== "string" || node.fan_out !== undefined || typeof node.id !== "string" || !isObj(doc[node.id])) return [];
    const fields = returnedFields(workflowPath(node.workflow), load);
    if (fields === null) return [];
    if (fields === undefined) return [noShape(node.id, node.workflow)];
    const keys = Object.keys(doc[node.id] as object);
    return [
      ...fields.required.filter((field) => !keys.includes(field)).map((field) => `${node.id}: ${node.workflow} が必ず返す欄 ${show(field)} が無い`),
      ...keys.filter((key) => !fields.declared.includes(key)).map((key) => `${node.id}: ${node.workflow} の返す形に無い欄 ${show(key)} がある`),
    ];
  });
}

// ステップの 1 つ目の AI のノードの型（下の stepForm が使う）。
const runForm = {
  id: "run",
  depends_on: ["assemble"],
  context: "fresh", // AI のノードは、前のノードの会話を引き継がずに始める（方式設計書の「決めたこと」）
  model: alias,
  allowed_tools: strings,
  // 渡した道具の一部（読ませないパスなど）を止めるステップだけが書く。
  denied_tools: optional(strings),
  // 出力の種類の札（Archon の output_type）。書いたステップは、output_format を、置き場の出力の形の正本の、その札の形と同じにする（上の sameOutput）。
  output_type: optional(string),
  // スキルとプラグインは、ほかの人の道具に乗るステップだけが書く。
  skills: optional(strings),
  plugins: optional(strings),
  systemPrompt: "$assemble.output.system",
  prompt: "$assemble.output.prompt\n\n# 入力\n$INPUTS.input\n",
  output_format: map,
};

// ステップの型。この形が正本である。docs/specs/prompt-assembly.md の「ステップの型」は、型の例と、型にした理由を持つ。
// doc は、調べるステップ。followup は、続きの問いの形を足すか。渡さなければ、doc が 3 つ目のノードを持つかで決まる。ひな形は doc を渡さず、followup を選ぶ。
export const stepForm = (file: string, has: (path: string) => boolean, doc?: unknown, followup?: boolean): unknown => {
  const nodes = isObj(doc) && Array.isArray(doc.nodes) ? doc.nodes : [];
  const follows = followup ?? nodes.length > 2;
  // 部品が在るかも見る。無い部品は、組み立てのコードを実際に動かすフィクスチャ（exec-code）が無いステップでは、AI を呼ぶまで分からないため。
  const materials = byHand([], (value, at) => {
    const wrong = strings(value, at);
    if (wrong.length > 0) return wrong;
    return (value as string[]).flatMap((name, i) => (has(inPlace(`${PLACE.material}/${name}.md`)) ? [] : [`${at}.${i}: ${inPlace(PLACE.material)}/${name}.md が無い`]));
  });
  const fields = follows ? ["system", "prompt", "followup"] : ["system", "prompt"];
  const assembled = Object.fromEntries(fields.map((field) => [field, { type: "string" }]));
  return {
    // 名前は、ファイル名と同じにする（決まった値なので、ひな形はファイル名から置く）。step- で始めることは、展開が止める（docs/specs/launch.md の「環境変数、向け直す場所、展開」）。
    name: basename(file, ".yaml"),
    description: string,
    inputs: { input: { description: string } },
    returns: follows ? "followup" : "run",
    nodes: [
      {
        id: "assemble",
        script: "assemble",
        runtime: "bun",
        // input を空にするのは、ステップへの入力を、組み立てのコードに渡さないためである（訳は、組み立ての仕様の「ステップの型」）。
        with: { ...Object.fromEntries(fields.map((field) => [field, materials])), input: "" },
        output_format: { type: "object", properties: assembled, required: fields },
      },
      runForm,
      // 続きの問い。run の会話を分岐して続ける。問いの文のほかは、run と同じ値にする。違うと、要求の頭（道具の定義とシステムプロンプト）が変わり、run の会話をキャッシュから読めない（docs/trials.md の検証 29）。
      ...(follows
        ? [
            {
              // 写す run は、調べるときは doc の run の値（同じ値かを見る）、ひな形では run の型（同じ仮の値を置く）。
              ...(isObj(nodes[1]) ? nodes[1] : runForm),
              id: "followup",
              depends_on: ["run"],
              context: { resume: "run" },
              prompt: "$assemble.output.followup\n",
            },
          ]
        : []),
    ],
  };
};

const structural: Rule[] = [
  {
    id: "step-has-the-shape",
    dir: inPlace(PLACE.step),
    files: /./,
    yaml: (doc, file, has) => differ(stepForm(file, has, doc), doc, ""),
    message: "ステップが、決めた型（このファイルの stepForm）と違う。理由: 型から外れたステップは、ステップごとに読み方が変わり、誤りの一部は動かすまで分からない。",
    note: `直し方: 括弧の中の場所を、組み立ての仕様の「ステップの型」の例に合わせる。部品が無いときは、${inPlace(PLACE.material)}/ に足すか、名前を直す。型そのものを変えるなら、stepForm と仕様の例を一緒に直す。`,
    fact: "型が文書にだけあったとき、ステップ（当時の steps/review.yaml）の入力の説明が引用符なしのカンマで切れ、残りが別のキーになっていた。bun run workflow-test は通り、この検査を入れて初めて見つかった（issue #26）。",
    premise: "ステップの YAML の全部を、人が書かずに仕組みが作るようになったら外せる（ひな形は、人が書く所を仮の値で残すので、当たらない）。",
    added: "2026-12-08",
  },
  {
    id: "output-matches-its-type",
    dir: inPlace(PLACE.step),
    files: /./,
    yaml: (doc, _file, _has, load) => sameOutput(doc, load),
    message: `札（output_type）を書いたステップの出力の形が、${OUTPUT_TYPES} の、その札の形と違う。理由: 同じ形を返すステップの写しが、黙ってずれる。`,
    note: `直し方: output_format を、${OUTPUT_TYPES} のその札の形と同じにする。形そのものを変えるなら、${OUTPUT_TYPES} と、札を書いたステップの全部を一緒に直す。`,
    fact: "PR #40 で、同じ形を返す目のステップ 6 つが出力の形を手で写していて、ステップごとに欄の説明と必須の欄がずれた（commit 7c7b58e で、そろえ直した）。",
    premise: "Archon が、出力の形を 1 か所に書いて引く機能を持ったら外せる（そのときは、その機能に替える）。",
    added: "2026-12-09",
  },
  {
    id: "reads-all-returned-fields",
    dir: inPlace(PLACE.workflow),
    files: /./,
    yaml: (doc, _file, _has, load) => readsAllFields(doc, load),
    message:
      "ワークフローを呼ぶ段の出力から読む欄が、呼んだワークフローの返す欄（返す段の output_format）とそろっていない。理由: 必ず返す欄を読み忘れるか、返す形に無い欄を読むと、その値が、失敗せずに黙って後へ届かない。",
    note: "直し方: 括弧の中の欄を、呼ぶ側で読む（判定の入力の見出しの下に置くなど）か、呼ばれる側の output_format から外す。出力の全体をスクリプトにも渡す段は読み忘れを見ず、fan_out の段は何も見ないので、そう書いてよい。欄の名前を検査に書いて通さない。",
    fact: "PR #239 で文書の目を 1 つ足したとき、返す欄を、呼ばれる側と、それを呼ぶ 2 つのワークフローと、フィクスチャに手でつないだ。呼ぶ側の 1 つから、その欄を読む行を消しても、返さない欄を読む行に替えても、bun run --cwd dev workflow-test は、判定の入力の字を確かめない例で通った（Archon v0.19.0）。入れるのはオーナーの判断（PR #239）。",
    premise: "Archon が、呼ぶ側の読む欄と呼ばれる側の返す欄の食い違いを、読み込みか workflow test のときに止めるようになったら外せる。",
    added: "2026-12-16",
  },
  {
    id: "step-input-picks-fields",
    dir: inPlace(PLACE.workflow),
    files: /./,
    yaml: (doc) => wholeOutputs(isObj(doc) ? doc.nodes : undefined),
    message:
      "ステップを取り込むノード（include:）に渡す値に、前のノードの出力が、欄を選ばずに丸ごと入っている。理由: ノードの間の受け渡しのための欄の名前まで AI に届き、前のノードが欄を足すと、要らない物も黙って届く（開発ルールの「ステップが受け取る値は、必要なものだけにする」）。",
    note: "直し方: AI が使う欄を選んで書く（$<ノード>.output.<欄>）。欄が 2 つ以上要るなら、欄ごとに見出しを付ける。スクリプトに渡す値は、この検査が見ないので、丸ごとでよい。",
    fact: "2026-12-29 の main で、27 か所が丸ごと渡していた。新しいワークフローを足すたびに写されて増え、PR #297 でも 14 か所書かれて、マージの前にレビューで直した（issue #301）。",
    premise: "Archon が、AI のノードに渡す値に欄の指定を求めるようになったら外せる。",
    added: "2026-12-29",
  },
  {
    id: "stubs-have-returned-fields",
    dir: `${ARSENAL}/tests/${PLACE.workflow}`,
    files: /\.stubs\.yaml$/,
    yaml: (doc, file, _has, load) => stubsHaveReturnedFields(doc, file, load),
    message:
      "フィクスチャの、ワークフローを呼ぶ段の差し替えの値が、呼んだワークフローの返す欄（返す段の output_format）とそろっていない。理由: 欠けた欄は、workflow-test で失敗せずに空として後へ渡り、つなぎの誤りを見逃す。",
    note: "直し方: 括弧の中の欄を、差し替えの値に足すか消す。値は、呼ばれる側の output_format の形に合わせる。差し替えを置かずに段を失敗させる例と、fan_out の段は、この検査が見ないので、そう書いてよい。",
    fact: "PR #239 で、差し替えの値から返す欄を 1 つ消しても、bun run --cwd dev workflow-test は通った（呼ぶ側の判定の入力の、その見出しの下が空になる）。",
    premise: "Archon の workflow test が、差し替えの値を、呼ばれる側の output_format に照らして止めるようになったら外せる。",
    added: "2026-12-16",
  },
];

// ---- 名指しの向き ----
// 置き場の物どうしが、どちらを名指ししてよいかの正本は、ここである（方式設計書の「参照の向き」は、読む向きで、別の話）。
// この検査は、方式設計書の「設計の考え方」の 1（依存は、変わりにくい側へ向ける）が破られたときの見張りで、考え方そのものではない。
// 名指しは、ほかの物の名前を、コメントを含めて字で書くこと。矢印の元は、先の物を名指ししてよい。矢印で結ばれていない物どうし（ステップとスクリプトなど）も、名指ししない。
//   ワークフロー → ステップとスクリプト。ステップ → 部品と aliases.yaml。置き場の全部 → engine/assemble/（script: assemble だけ）。arsenal/tests/ は、配線を確かめるので、全部を名指ししてよい。
// 名指しを許さない所のファイルの全文に、その物の名前が出たら止める。どこで何を許さないかは、下の rules の naming(...) の並びにある。
// 名前は、置き場に今あるファイルの名前（拡張子を除く。部品は arsenal/prompts/ からのパス、別名は aliases.yaml のキー）から作るので、足すたびに検査を直さない。tests/ は見ない。
// 同じ置き場の中どうし（ステップが別のステップを、など）は見ない。ファイルは自分の名前（name: など）を持つので、自分だけを除く書き方が要り、それで困った事実がまだ無い。
// 呼び出し元（arsenal の外）の名前は見ない。名前の一覧を arsenal に置くと、それ自体が呼び出し元を名指しすることになるため（方式設計書の「呼び出し元の層と arsenal の層」の境界の文で守る）。
type Kind = "workflow" | "step" | "material" | "script" | "alias";
const KIND_JA: Record<Kind, string> = { workflow: "ワークフロー", step: "ステップ", material: "部品", script: "スクリプト", alias: "モデルの別名" };
const DIR: Record<Exclude<Kind, "alias">, string> = { ...PLACE, script: "scripts" };
const NAMED: Record<Exclude<Kind, "alias">, RegExp> = {
  workflow: new RegExp(`^${ARSENAL}/${DIR.workflow}/([^/]+)\\.yaml$`),
  step: new RegExp(`^${ARSENAL}/${DIR.step}/([^/]+)\\.yaml$`),
  material: new RegExp(`^${ARSENAL}/${DIR.material}/(.+)\\.md$`), // 部品は、ステップが書くとおりの arsenal/prompts/ からのパス
  script: new RegExp(`^${ARSENAL}/${DIR.script}/([^/]+?)(?<!\\.test)\\.ts$`), // テストは、script: から呼ぶ物ではないので、名前に数えない
};
function namesOf(kind: Kind, files: string[], read: Read): string[] {
  if (kind !== "alias") return files.flatMap((file) => file.match(NAMED[kind])?.[1] ?? []);
  if (!files.includes(ALIASES)) return [];
  const text = read(ALIASES);
  if (text === undefined) return [];
  let doc: unknown;
  try {
    doc = Bun.YAML.parse(text);
  } catch (error) {
    throw new Error(`${ALIASES} を YAML として読めない: ${error instanceof Error ? error.message : String(error)}`);
  }
  // 形が違うときに空の一覧を返すと、黙って別名を見なくなる。
  if (!isObj(doc) || !isObj(doc.aliases)) throw new Error(`${ALIASES} に、aliases: の対応表が無い（別名が無いときは aliases: {}）`);
  return Object.keys(doc.aliases);
}
// 1 語の名前（ハイフンも / も @ も無い。run、ok など）は、ふつうの語やコードの識別子と区別できないので、置き場のパスの形（scripts/ok）でだけ当てる。
// 別名は、パスの形が無いので、1 語の物（@ もハイフンも無いキー）は見ない。ステップの model: は @ で始まる別名しか書けない（stepForm）。
const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// 語の境目で当てる。前後が英数字、下線、ハイフンなら、別の名前の一部なので当てない。
const nameIn = (kinds: Kind[]) => (files: string[], read: Read) => {
  const words = kinds
    .flatMap((kind) =>
      namesOf(kind, files, read).flatMap((name) => {
        if (/[-/@]/.test(name)) return [literal(name)];
        return kind === "alias" || name === "" ? [] : [literal(`${DIR[kind]}/${name}`)];
      }),
    )
    .sort((a, b) => b.length - a.length);
  if (words.length === 0) return undefined;
  return new RegExp(`(?<![\\w-])(?:${words.join("|")})(?![\\w-])`);
};
const naming = (dir: string, kinds: Kind[]): Rule => ({
  id: "naming-follows-direction",
  dir,
  files: /./,
  forbid: nameIn(kinds),
  message: `${dir} が、名指ししてはいけない物（${kinds.map((kind) => KIND_JA[kind]).join("、")}）の名前を持っている（括弧の中）。理由: 名指しされる側が、名指しする側を知ると、名指しする側に物を足すたびに、名指しされる側を直すことになる。`,
  note: "直し方は、方式設計書の「設計の考え方」の 1 で決まる。コメントや理由なら、使う側の名前ではなく、自分の役と、受け取る物・返す物で書く（開発ルールの「足す理由と前提を 1 行で記録する」）。受け取る側が、出す側の違いを名前で見分けて埋めているなら、出す側を約束の形にそろえる。ほかの物の値を持っているなら、変わる速さと効く範囲の合う置き場へ移し、置き場が無ければ、近い所に置かずに置き場を先に決める（開発ルールの「置き場の無い物は、近い所に置かない」）。例が要るなら、置き場に無い名前を使うか、仕様の章を指す。許す向きは、このファイルの「名指しの向き」にある。",
  fact: "engine/launch/archon-config.yaml がステップの名前と役の訳を持ち、ステップを足すたびに engine/ を直していた（PR #42）。別名を aliases.yaml へ移した後も、そのコメントがステップを名指ししていた。差分を集めるスクリプトの頭のコメントが、呼ぶワークフローを名指しし、呼ぶ側を足すたびに直す形になっていた（PR #25）。2 本目のワークフローの、結果をまとめるスクリプトが、特定のステップの名前と癖（状態を返さない）を中で埋めていた（PR #40）。どれも、向きを決めた文書があっても、人のレビューと道具のレビューで見落とされた。",
  premise: "置き場の物が、名前の字ではなく、Archon が解く宣言（include: など）だけで互いを指すようになったら外せる。",
  added: "2026-12-09",
});

// ---- 部品の写しと、試しの答えの語 ----
// 部品の文は、コメントを除いて「。」と改行で区切り、行の頭の印（箇条の - と番号、見出しの #）を除いて比べる。
// jscpd などの写しの道具は、語の切れ目を空白で決めるので、空白の無い日本語の文の写しを拾えない（issue #177）。
// 22 字は、2026-12-13 の main の部品で測った値。その時に 21 字以下で同じ文だったのは、役の部品が自分の道具の範囲を言う決まり文句
// （「渡された文が、あなたに渡る物のすべてである」〔21 字〕、「読むだけで、ファイルは書き換えない」〔17 字〕など）で、写した決まりではなかった。
// 見直す時: 22 字以上の決まり文句が当たったとき、または、21 字以下の写しがレビューで見つかったとき。
const SENTENCE = 22;
// Markdown のコメント（<!-- … -->）は、AI に渡らない（組み立ての仕様の「部品」）。出所の書き置きは同じ文献を何度も指すので、比べない。
const sentencesOf = (text: string) =>
  text
    .replace(/<!--[\s\S]*?-->/g, "")
    .split(/[。\n]/)
    .map((line) => line.replace(/^\s*(?:[-*]|\d+\.|#+)\s+/, "").trim())
    .filter((line) => line.length >= SENTENCE);
const inMaterials = (file: string) => file.startsWith(`${inPlace(PLACE.material)}/`);
const copiedSentences = (files: string[], read: Read) => {
  const owners = new Map<string, Set<string>>();
  for (const file of files.filter(inMaterials)) {
    for (const sentence of sentencesOf(read(file) ?? "")) owners.set(sentence, (owners.get(sentence) ?? new Set()).add(file));
  }
  const words = [...owners].flatMap(([sentence, where]) => (where.size > 1 ? [literal(sentence)] : [])).sort((a, b) => b.length - a.length);
  return words.length === 0 ? undefined : new RegExp(words.join("|"));
};
// 試しは、答えが分かっている入力でワークフローを動かす確かめで、arsenal/tests/ の下の <試しの名前>.trial.yaml に置く（検証記録の頭の、arsenal 自身の振る舞いの置き場）。
// 検査が読むのは、最上位の answers:（部品に出てはいけない答えの語の並び）だけである。ほかのキーは見ない。
// 答えの書き方（試しの返りを答えと照らすときの落とし穴。移す元の比べの仕組みの測りで、誤った当たりと外れが出た。issue #185）:
//   - 答えの語は、部品の名前か 2 語以上の言い方にする。1 語だけの普通の語は、関わりの無い文に当たる。並べた語の全部が当たって当たりとするなら、そう書く。
//   - 名前を照らすときは、前後に英数字、_、- が続く所に当てない（mcp が fastmcp に、langgraph が langgraph-checkpoint-postgres に当たる）。
//   - 返りを答えと照らすのは、返りが見た commit が、答えを書いた commit と同じときだけにする。違う commit の返りは、答えの外の変更を見ている。
const TRIAL = new RegExp(`^${ARSENAL}/tests/.+\\.trial\\.yaml$`);
const trialAnswers = (files: string[], read: Read) => {
  const words = files
    .filter((file) => TRIAL.test(file))
    .flatMap((file) => {
      const doc: unknown = Bun.YAML.parse(read(file) ?? "");
      const answers = isObj(doc) ? doc.answers : undefined;
      // 形が違うときに空の並びとして通すと、黙って語を見なくなる。
      if (!Array.isArray(answers) || answers.length === 0 || !answers.every((word) => typeof word === "string" && word !== ""))
        throw new Error(`${file} に、answers: の語の並び（空でない文字列）が無い`);
      return (answers as string[]).map(literal);
    })
    .sort((a, b) => b.length - a.length);
  return words.length === 0 ? undefined : new RegExp(words.join("|"));
};
const material = inPlace(PLACE.material);
const leaks: Rule[] = [
  {
    id: "material-not-copied",
    dir: material,
    files: /\.md$/,
    forbid: copiedSentences,
    message: `${material}/ の ${SENTENCE} 字以上の同じ文（括弧の中）が、2 つ以上の部品にある。理由: 写した文は、片方だけが直されて食い違う（方式設計書の「設計の考え方」の 2）。`,
    note: "直し方: その文を 1 つの部品にだけ置き、ほかのステップは、その部品を並べて受け取る。同じ会話の続きの問いなら、続きの側から消す。部品ごとに違う中身なら、それぞれの中身を名指して書き分ける。字を少し変えて通さない。",
    fact: "PR #174 で、抜き書きの決まりの 3 行が 2 つの手順の部品に、観点の選び方の 1 文が 3 つの部品に写されていた。人が読んで見つけ、jscpd では 0 件だった（issue #177）。",
    premise: "部品の組み立てが、同じ文を 2 か所に置けない形（文の単位で 1 つの正本から引くなど）になったら外せる。",
    added: "2026-12-13",
  },
  {
    id: "material-not-answer",
    dir: material,
    files: /\.md$/,
    forbid: trialAnswers,
    message: `${material}/ に、試し（arsenal/tests/ の .trial.yaml）の答えの語（括弧の中）がある。理由: 答えを部品に書くと、試しが確かめる物が無くなり、ほかの入力に効かない文が残る。`,
    note: "直し方: 部品から答えの語を消し、どの入力にも効く決まりで書く。例が要るなら、どの試しの答えでもない分野の例にする。試しの answers: を消して通さない。",
    fact: "PR #174 で、ワークフローを確かめる試しの答えの語（ジョブが手で今すぐ動かせるか、決まった時刻にしか動かないか）が、部品の例に入っていた。人が読んで見つけた（issue #177）。",
    premise: "部品を書く人と AI が、試しの答えを読めない置き方（試しをリポジトリの外に置くなど）にしたら外せる。",
    added: "2026-12-13",
  },
];

export const rules: Rule[] = [
  {
    id: "content-is-not-code",
    dir: inPlace(PLACE.material),
    allow: /\.md$/,
    message: `${inPlace(PLACE.material)}/ に、Markdown 以外のファイルがある。理由: 部品の置き場には AI に渡す文だけを置き、コードを置かない。`,
    note: "直し方: ワークフローの処理は arsenal/scripts/ に、仕組みのコードは engine/ に置く。",
    fact: "旧ファクトリーは、プロンプトやスキーマと同じ場所に、コードを置いていた。",
    premise: "部品を Markdown 以外の形式で持つと決めたら見直す。",
    added,
  },
  codeIsTypescript("engine"),
  codeIsTypescript(inPlace("scripts")),
  configDir(inPlace(PLACE.workflow)),
  ...SCRIPT_DIRS.flatMap((dir) => [configDir(dir), noPackages(dir), staysThin(dir)]),
  {
    id: "launch-stays-small",
    dir: "engine/launch",
    files: SOURCE,
    maxLines: 135,
    per: "dir",
    message: "engine/launch/ のコードの合計が 135 行を超えた。理由: 起動スクリプトは、環境を整えて Archon に渡すだけに保つ。",
    note: `直し方: 足した処理を、Archon の設定でできないかを先に調べる。${notSplit}`,
    fact: "旧ファクトリーは、起動の処理でホームディレクトリまで向け直し、鍵の保管場所の探索や git の設定の扱いなど、周辺の処理が増えた。上限は、初めの 100 から 110 に上げた。Windows では、Archon の成果物の名前（archon-windows-x64.exe）が、元の名前の作り方（archon-win32-x64）と合わず、名前と置く名前を決める 1 行が要ったため（CI で、入れる所からフィクスチャまで通るのを確かめた）。110 から 135 に上げたのは、Archon v0.20 が、打った場所でなく登録した場所で動くようになり、作業ツリーから起動しても本体を見たので、打った場所を登録して指す処理が要ったため（検証 52）。その処理を外せたら、上限も戻す。",
    premise: "起動スクリプトをやめたら外せる。",
    added,
  },
  {
    id: "expand-stays-small",
    dir: "engine/expand",
    files: SOURCE,
    maxLines: 110,
    per: "dir",
    message:
      "engine/expand/ のコードの合計が 110 行を超えた。理由: 展開は、置き場を Archon の読める形へ写し、設定の字をつなげるだけの処理に保つ。育つと、中身の書き換えや条件による出し分けが入り込む。",
    note: `直し方: 足した処理を、置き場の決まりか Archon の機能に移せないかを先に調べる。${notSplit}`,
    fact: "旧ファクトリーは、もっともらしい理由でオプションと構造を 1 つずつ足し続け、減らす力が働かなかった。上限は、初めの 100 から 110 に上げた。Windows では、フォルダを読んだ結果が \\ で区切られて返り、展開が止まったので、区切りを / にそろえる直しが要った。モデルの別名を置き場へ移し、Archon に渡す設定を 2 つのファイルの字をつなげて 1 つに合わせる処理が要った（検証 21）。",
    premise: "Archon が、ワークフロー、ステップ、部品を分けた置き場を、そのまま読めるようになったら外せる（Archon の issue #7302 で入った形で外せない訳は、方式設計書の「分ける訳」）。",
    added: addedForLayout,
  },
  ...structural,
  naming("engine", ["workflow", "step", "material", "script", "alias"]),
  naming(inPlace(PLACE.workflow), ["material", "alias"]),
  naming(inPlace(PLACE.step), ["workflow", "script"]), // 自分の名前（name:）を持つので、ステップの名前は見ない
  naming(inPlace("scripts"), ["workflow", "step", "material", "alias"]), // 同じフォルダの部品の取り込み（./a）があるので、スクリプトの名前は見ない
  naming(inPlace(PLACE.material), ["workflow", "step", "script", "alias"]),
  naming(ALIASES, ["workflow", "step", "material", "script"]),
  ...leaks,
];

const countLines = (text: string) => (text === "" ? 0 : text.replace(/\n$/, "").split("\n").length);

// 調べるのは、git が管理するファイルだけである。管理に入れていないファイルまで拾うと、
// OS やエディターが作るファイル（.DS_Store、.swp など）で、手元だけ失敗する。新しいファイルは、git add してから調べる。
function tracked(root: string): { files: string[] } | { error: string } {
  const git = Bun.spawnSync(["git", "-C", root, "ls-files", "-z"]);
  if (git.exitCode !== 0) return { error: git.stderr.toString().trim() };
  // 手元で消して、git にまだ伝えていないファイルは、一覧に残るので除く。切れたリンクは残す（読めないファイルとして報告する）。
  const onDisk = (file: string) => {
    try {
      return lstatSync(join(root, file), { throwIfNoEntry: false }) !== undefined;
    } catch {
      return false; // 途中のディレクトリが、ファイルに置き換わっている
    }
  };
  // マージの衝突の間は、同じファイルが複数回返るので、重複を除く。
  return { files: [...new Set(git.stdout.toString().split("\0").filter(Boolean))].filter(onDisk) };
}

const unchecked = (where: string, what: string, note: string) => `${where}: error[cannot-check]: ${what}。理由: 調べないまま通すと、違反を見逃す。\n = 直し方: ${note}`;
type Text = { file: string; text: string };
type Report = (where: string) => void;

// YAML として読めないファイルは、調べられないと報告する。
function checkYaml(yaml: NonNullable<Rule["yaml"]>, texts: Text[], has: (path: string) => boolean, load: (path: string) => unknown, report: Report, errors: Set<string>) {
  for (const { file, text } of texts) {
    let doc: unknown;
    try {
      doc = Bun.YAML.parse(text);
    } catch (error) {
      errors.add(unchecked(file, `YAML として読めない（${error instanceof Error ? error.message : String(error)}）`, "YAML の書き方を直す。"));
      continue;
    }
    for (const difference of yaml(doc, file, has, load)) report(`${file}（${difference}）`);
  }
}
// 語を作れなければ、調べられないと報告する。dir は、定義の dir。
function checkForbid(rule: NonNullable<Rule["forbid"]>, dir: string, texts: Text[], files: string[], read: Read, report: Report, errors: Set<string>) {
  let forbid: RegExp | undefined;
  try {
    forbid = typeof rule === "function" ? rule(files, read) : rule;
  } catch (error) {
    errors.add(unchecked(dir, `調べる語を作れない（${error instanceof Error ? error.message : String(error)}）`, "括弧の中のファイルを直す。"));
    return;
  }
  if (forbid === undefined) return;
  for (const { file, text } of texts) {
    const at = text.search(forbid); // search は、g の付いた正規表現でも、前の検索の位置を引き継がない
    if (at >= 0) report(`${file}:${text.slice(0, at).split("\n").length}（${text.slice(at).match(forbid)?.[0]}）`);
  }
}
function checkLines(rule: { dir: string; maxLines: number; per: "dir" | "file" }, texts: Text[], report: Report) {
  const sizes = texts.map(({ file, text }) => ({ where: file, lines: countLines(text) }));
  const targets = rule.per === "file" ? sizes : [{ where: rule.dir, lines: sizes.reduce((sum, size) => sum + size.lines, 0) }];
  for (const { where, lines } of targets) if (lines > rule.maxLines) report(`${where}（${lines} 行）`);
}

// root は、git のリポジトリのルートを渡す。途中のディレクトリを渡すと、パスが定義の dir と合わず、何も調べない。
export function check(root: string): string[] {
  const listed = tracked(root);
  if ("error" in listed) return [unchecked(root, `git で、ファイルの一覧を取れない（${listed.error}）`, "git のエラーの文に従って直す。")];
  const { files } = listed;
  const present = new Set(files);
  const errors = new Set<string>();
  // 読めないファイル（切れたリンク、ディレクトリへのリンク）は、例外で止めずに報告する。
  const read = (file: string): string | undefined => {
    try {
      return readFileSync(join(root, file), "utf8");
    } catch {
      errors.add(unchecked(file, "ファイルを読めない", "切れたリンクや、ディレクトリへのリンクを置かない。"));
    }
  };
  // 検査が読む、置き場の側の YAML（出力の形の正本など）。git が管理していない物は、無いとする。
  const load = (path: string): unknown => {
    if (!present.has(path)) return undefined;
    const text = read(path);
    try {
      return text === undefined ? undefined : Bun.YAML.parse(text);
    } catch {
      return undefined;
    }
  };
  for (const rule of rules) {
    const report = (where: string) => errors.add(`${where}: error[${rule.id}]: ${rule.message}\n = ${rule.note}`);
    const all = files.filter((file) => file === rule.dir || file.startsWith(`${rule.dir}/`));
    if (rule.allow !== undefined) {
      for (const file of all.filter((file) => !rule.allow.test(file))) report(file);
      continue;
    }
    const texts = all
      .filter((file) => rule.files.test(file))
      .flatMap((file) => {
        const text = read(file);
        return text === undefined ? [] : [{ file, text }];
      });
    if (rule.yaml !== undefined) checkYaml(rule.yaml, texts, (path) => present.has(path), load, report, errors);
    else if (rule.forbid !== undefined) checkForbid(rule.forbid, rule.dir, texts, files, read, report, errors);
    else checkLines(rule, texts, report);
  }
  return [...errors];
}

if (import.meta.main) {
  const errors = check(join(import.meta.dir, "../.."));
  for (const error of errors) console.error(error);
  process.exit(errors.length > 0 ? 1 : 0);
}
