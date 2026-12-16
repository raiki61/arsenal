// ステップのひな形を作る。使い方: bun run --cwd dev new-step step-<名前>
// 作るのは、ステップの定義と、そのフィクスチャの 2 つだけである（置き場は、展開の ARSENAL と PLACE）。作った後は、普通のファイルとして人が直す。
// 中身は、検査の型（engine/lint/rules.ts の stepForm）から作り、ひな形の写しを別に持たない（型を変えたときに直す所を 1 つにするため）。
// --followup を付けると、続きの問い（開発ルールの「同じ AI への続きの問いは、ステップの中で、同じ会話に出す」）のノードも置く。続きのノードの output_format は、run の物を YAML の参照で引き、1 か所を埋めれば済むようにする（組み立ての仕様の「ステップの型」）。
// --followup を足した訳と外す条件は、開発ルールの「やり方は 1 つにする」の例外にある。
// ここが型について知っているのは、inputs のキーと、ノードの id と、AI のノード（script の無いノード）の output_format だけである。
// 部品のファイルは作らない（with: の並びは空にする）。どの部品を並べるかはステップごとに選ぶ物で、在る部品を使うこともあるため。
// モデルの別名も作らない（model は仮の値 @TODO にし、arsenal/aliases.yaml は触らない）。どの別名を使うかもステップごとに選ぶ物で、在る別名を使うこともあるため。
// Archon がステップのひな形を作れるようになったら、このファイルは外せる（開発ルールの「Archon に無い機能を、自作で補わない」）。
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ARSENAL, NAME, PLACE, STEP } from "../expand/expand";
import { blank, stepForm } from "../lint/rules";

// root は、リポジトリの根。作ったファイルの、根からのパスを返す。
// followup は、続きの問いのノードを置くか。
export function newStep(root: string, name: string, followup = false): string[] {
  if (!name.startsWith(STEP) || !NAME.test(`${name}.yaml`)) throw new Error(`${name}: ステップの名前は step-<名前>（英小文字、数字、ハイフン）にする`);
  const step = `${ARSENAL}/${PLACE.step}/${name}.yaml`;
  const { value, fill } = blank(stepForm(step, () => true, undefined, followup));
  const form = value as { inputs: Record<string, unknown>; nodes: { id: string; script?: string; output_format?: unknown }[] };
  const ai = form.nodes.filter((node) => node.script === undefined);
  const [run, ...later] = ai;
  for (const node of later) node.output_format = run?.output_format; // 同じ物を置き、YAML の参照（& と *）にする
  const shared = later.map((node) => `nodes.${form.nodes.indexOf(node)}.output_format`); // 埋めるのは run の 1 か所
  // フィクスチャの形は、Archon の workflow test の fixtures（組み立ての仕様の「テスト項目」）。AI のノードの答えは、型の output_format の仮の値（rules.ts の map）に合う {} にする。
  const example = {
    ...Object.fromEntries(ai.map((node) => [node.id, {}])),
    fixture: { expect: "completed", reached: form.nodes.map((node) => node.id), inputs: Object.fromEntries(Object.keys(form.inputs).map((key) => [key, "stub input"])) },
    "exec-code": true,
  };
  // 1 行目に埋める所を書き、その下に YAML を置く。
  // Bun は参照の印（& と *）をキーの次の行に書くので、整形（biome）の形に合わせてキーの行へ寄せる。
  const yaml = (body: unknown) => Bun.YAML.stringify(body, null, 2).replace(/:\n\s+([&*]\w+)/g, ": $1");
  const file = (fill: string, rewrite: string, body: unknown) => `# 埋める所: ${fill}。埋めたら、この行を、${rewrite}の 1 行に書き換える。\n${yaml(body)}\n`;
  const files: Record<string, string> = {
    [step]: file(`${fill.filter((place) => !shared.includes(place)).join(", ")}（組み立ての仕様の「ステップの型」）`, "ステップが何をするか", value),
    [`${ARSENAL}/tests/${PLACE.step}/${name}/assembled.stubs.yaml`]: file(
      `${ai.map((node) => `${node.id}:`).join(", ")}（AI のノードの答えの代わり。output_format に合う値）。部品を並べたら、fixture.resolved-text-contains に、prompt: に並べた部品の見出しを足す（system: の部品は届く文に入らない。組み立ての仕様の「テスト項目」）`,
      "この例が何を確かめるか",
      example,
    ),
  };
  const taken = Object.keys(files).filter((file) => existsSync(join(root, file)));
  if (taken.length > 0) throw new Error(`${taken.join(", ")}: もう在る。ひな形は、新しいステップにだけ作る`);
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text, { flag: "wx" }); // 確かめた後に別の物ができていても、上書きしない
  }
  return Object.keys(files);
}

if (import.meta.main) {
  try {
    const flag = "--followup";
    const args = process.argv.slice(2);
    const names = args.filter((arg) => arg !== flag);
    if (names.length !== 1) throw new Error(`使い方: bun run --cwd dev new-step step-<名前> [${flag}]（名前は 1 つ。${flag} で続きの問いのノードも置く）`);
    const files = newStep(join(import.meta.dir, "../.."), names[0] ?? "", args.includes(flag));
    console.log(`作った: ${files.join(", ")}\n次に: 埋める所を埋め、git add してから、bun run --cwd dev check と bun run --cwd dev workflow-test を通す。`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
