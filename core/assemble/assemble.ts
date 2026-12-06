// プロンプトの組み立ての本体。決まりの正本は docs/specs/prompt-assembly.md で、章の番号はその文書のものである。
// Archon も Claude Code も知らない。受け取るのは、ステップ名、値、作業ディレクトリ、実行環境の注意の名前だけである（10 章）。
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, join, sep } from "node:path";

export type Request = {
  step: string;
  run: Record<string, string>; // 共通の値（4.1）。Archon の宣言には型が無いので、文字列のまま受け取る
  results: Record<string, string>; // ステップの結果。名前から、JSON の文字列へ
  workDir: string; // 作業ディレクトリの絶対パス
  notes: string[]; // 実行環境の注意の名前。実行ツール用、モデル用の順（3.3）
};

type Kind =
  | "step-not-found"
  | "step-invalid"
  | "unknown-key"
  | "facet-not-found"
  | "run-name-invalid"
  | "input-missing"
  | "input-unexpected"
  | "input-not-json"
  | "path-invalid"
  | "too-long"
  | "record-failed";

// エラーの行の形（5.3）は、ここだけが持つ。ラッパーは message を出すだけにする。
export class AssembleError extends Error {
  constructor(kind: Kind, detail: string) {
    super(`assemble: ${kind}: ${detail}`);
  }
}

// 内容を探す起点は、このファイルの位置から求めた arsenal の根である。カレントディレクトリは使わない（10 章）。
const root = join(import.meta.dir, "../..");
const LIMIT = 50_000;
const NAME = /^[a-z][a-z0-9-]*$/; // ステップ名とファセット名（2 章）
const VALUE = /^[a-z][a-z0-9_]*$/; // 値の名前（2 章）
// ステップ定義のキー（3.4）。writes_files は、AI がファイルを書くステップを作るまで実装しない（12 章）。
const SINGLE = ["persona", "instruction", "output_contract"] as const;
const MANY = ["knowledge", "criteria", "policies", "inputs"] as const;
type Step = Record<(typeof SINGLE)[number], string> & Record<(typeof MANY)[number], string[]>;

function readStep(step: string): Step {
  const where = `steps/${step}.json`;
  if (!NAME.test(step) || !existsSync(join(root, where))) throw new AssembleError("step-not-found", where);
  let def: unknown;
  try {
    def = JSON.parse(readFileSync(join(root, where), "utf8"));
  } catch (error) {
    throw new AssembleError("step-invalid", `${where}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (def === null || typeof def !== "object" || Array.isArray(def)) throw new AssembleError("step-invalid", `${where}: not an object`);
  const keys: Record<string, unknown> = { ...def };
  const known: readonly string[] = [...SINGLE, ...MANY];
  const unknown = Object.keys(keys).filter((key) => !known.includes(key));
  if (unknown.length > 0) throw new AssembleError("unknown-key", `${where}: ${unknown.join(", ")}`);
  for (const key of SINGLE) if (typeof keys[key] !== "string") throw new AssembleError("step-invalid", `${where}: ${key} must be one name`);
  for (const key of MANY) {
    keys[key] ??= [];
    const value = keys[key];
    if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) throw new AssembleError("step-invalid", `${where}: ${key} must be an array of names`);
  }
  const bad = (keys.inputs as string[]).filter((name) => !VALUE.test(name) || name === "run");
  if (bad.length > 0) throw new AssembleError("step-invalid", `${where}: input names must match ${VALUE.source} and not be run: ${bad.join(", ")}`);
  return keys as Step;
}

// ファセットとレビュー観点を、根からの相対パスで読む。前後の空白と改行を除く（5.1）。
function readPart(name: string, where: string): string {
  if (!NAME.test(name) || !existsSync(join(root, where))) throw new AssembleError("facet-not-found", where);
  return readFileSync(join(root, where), "utf8").trim();
}
const facet = (kind: string, name: string) => readPart(name, `facets/${kind}/${name}.md`);
// レビュー観点は、フロントマターを除いた本文を使う（3.2）。
const criterion = (name: string) =>
  readPart(name, `criteria/${name}/SKILL.md`)
    .replace(/^---\n[\s\S]*?\n---(\n|$)/, "")
    .trim();
// 実行環境の注意は、ファイルが無いときと空のときに、何も出さない（3.3）。
function note(name: string): string {
  const path = join(root, "runtime-notes", `${name}.md`);
  return NAME.test(name) && existsSync(path) ? readFileSync(path, "utf8").trim() : "";
}

// 値を 1 つにまとめる（4.2）。ステップの結果だけを JSON として読む。
// 共通の値の名前も、値の名前の決まり（2 章）で確かめる。ハイフンのある名前は、Archon の環境変数で下線に替わり、
// ラッパーがステップの結果と見分けられなくなるためである。
function collect(request: Request, inputs: string[]): Record<string, unknown> {
  const badRun = Object.keys(request.run).filter((name) => !VALUE.test(name));
  if (badRun.length > 0) throw new AssembleError("run-name-invalid", `names must match ${VALUE.source}: ${badRun.join(", ")}`);
  const given = Object.keys(request.results);
  const missing = inputs.filter((name) => !given.includes(name));
  if (missing.length > 0) throw new AssembleError("input-missing", missing.join(", "));
  const extra = given.filter((name) => !inputs.includes(name));
  if (extra.length > 0) throw new AssembleError("input-unexpected", extra.join(", "));
  const values: Record<string, unknown> = { run: request.run };
  for (const name of inputs) {
    try {
      values[name] = JSON.parse(request.results[name] as string);
    } catch {
      throw new AssembleError("input-not-json", name);
    }
  }
  return values;
}

// _path で終わるフィールドを、入れ子と配列の中まで確かめる（7.4）。
function checkPaths(value: unknown, at: string, workDir: string): void {
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) checkPaths(item, `${at}[${index}]`, workDir);
    return;
  }
  if (value === null || typeof value !== "object") return;
  for (const [key, item] of Object.entries(value)) {
    if (key.endsWith("_path")) checkPath(item, `${at}.${key}`, workDir);
    checkPaths(item, `${at}.${key}`, workDir);
  }
}
function checkPath(value: unknown, at: string, workDir: string): void {
  const invalid = (why: string) => new AssembleError("path-invalid", `${at}: ${why}`);
  if (typeof value !== "string" || !isAbsolute(value)) throw invalid("not an absolute path");
  if (!existsSync(value)) throw invalid(`${value} does not exist`);
  const real = realpathSync(value);
  const base = realpathSync(workDir);
  if (real !== base && !real.startsWith(base + sep)) throw invalid(`${value} is outside the work directory`);
  const stat = statSync(real);
  if (!stat.isFile() || stat.size === 0) throw invalid(`${value} is not a file with content`);
}

// 見出しの行、改行、本文の順。同じセクションの複数のファイルは --- で区切る。中身が 0 個なら出さない（5.1）。
function section(title: string, bodies: string[]): string[] {
  return bodies.length === 0 ? [] : [`# ${title}\n${bodies.join("\n\n---\n\n")}`];
}

export function assemble(request: Request): string {
  const step = readStep(request.step);
  const values = collect(request, step.inputs);
  checkPaths(values, "input", request.workDir);
  const prompt = `${[
    ...section("ペルソナ", [facet("personas", step.persona)]),
    ...section("ナレッジ", [...step.knowledge.map((name) => facet("knowledge", name)), ...step.criteria.map(criterion)]),
    ...section(
      "ポリシー",
      step.policies.map((name) => facet("policies", name)),
    ),
    ...section("インストラクション", [facet("instructions", step.instruction)]),
    ...section("出力契約", [facet("output-contracts", step.output_contract)]),
    ...section("実行環境の注意", request.notes.map(note).filter(Boolean)),
    ...section("入力", [`\`\`\`json\n${JSON.stringify(values, null, 2)}\n\`\`\``]),
  ].join("\n\n")}\n`;
  const length = [...prompt].length;
  if (length > LIMIT) throw new AssembleError("too-long", `${length} code points (limit ${LIMIT})`);
  return prompt;
}
