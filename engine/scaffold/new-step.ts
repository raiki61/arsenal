// ステップのひな形を作る。使い方: bun run --cwd dev new-step step-<名前>
// 作るのは、ステップの定義（steps/）と、その答えの例（tests/steps/）の 2 つだけである。作った後は、普通のファイルとして人が直す。
// 中身は、検査の型（engine/lint/rules.ts の stepForm）から作る。型を変えても、ここは直さない。
// 部品は作らない。並べる部品は、ステップごとに選ぶ物で、同じ部品を複数のステップが使うため。
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { NAME } from "../expand/expand";
import { blank, stepForm } from "../lint/rules";

// root は、リポジトリの根。作ったファイルの、根からのパスを返す。
export function newStep(root: string, name: string): string[] {
  if (!name.startsWith("step-") || !NAME.test(`${name}.yaml`)) throw new Error(`${name}: ステップの名前は step-<名前>（英小文字、数字、ハイフン）にする`);
  const step = `steps/${name}.yaml`;
  const { value, fill } = blank(stepForm(step, () => true));
  const form = value as { inputs: Record<string, unknown>; returns: string; nodes: { id: string }[] };
  // 答えの例の形は、Archon の workflow test の fixtures（組み立ての仕様の 6 章）。AI のノード（returns）の答えは、空の output_format に合う {} にする。
  const example = {
    [form.returns]: {},
    fixture: { expect: "completed", reached: form.nodes.map((node) => node.id), inputs: Object.fromEntries(Object.keys(form.inputs).map((key) => [key, "stub input"])) },
    "exec-code": true,
  };
  const files: Record<string, string> = {
    [step]: `# 埋める所: ${fill.join(", ")}（組み立ての仕様の 2 章）。埋めたら、この行を、ステップが何をするかの 1 行に書き換える。\n${Bun.YAML.stringify(value, null, 2)}\n`,
    [`tests/${step.replace(/\.yaml$/, "")}/assembled.stubs.yaml`]: `# 埋める所: ${form.returns}（output_format に合う値）。部品を並べたら、fixture.resolved-text-contains に部品の見出しを足す（組み立ての仕様の 6 章）。\n${Bun.YAML.stringify(example, null, 2)}\n`,
  };
  const taken = Object.keys(files).filter((file) => existsSync(join(root, file)));
  if (taken.length > 0) throw new Error(`${taken.join(", ")}: もう在る。ひな形は、新しいステップにだけ作る`);
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return Object.keys(files);
}

if (import.meta.main) {
  try {
    const files = newStep(join(import.meta.dir, "../.."), process.argv[2] ?? "");
    console.log(`作った: ${files.join(", ")}\n次に: 埋める所を埋め、git add してから、bun run --cwd dev check と bun run --cwd dev workflow-test を通す。`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
