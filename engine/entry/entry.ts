// 会話の入口のスキル（skills/<名前>/SKILL.md）を、ワークフローの定義から作る。ワークフロー 1 本に、同じ名前のスキルを 1 つ作る。
// 中身は、ワークフローの定義の description（Archon の文書 reference/workflow-language.md: 会話の AI がワークフローを選ぶときに読む欄）と、
// 共通の手順（skills/run-workflow/SKILL.md）の本文をつないだ物である。ここが持つのは、頭の数行の書き方だけで、個別のワークフローの名前も中身も知らない。
// 手順の本文をスキルの中に入れるのは、スキルの中の ${CLAUDE_PLUGIN_ROOT} だけが、Claude Code の置き換えでプラグインの場所になるため（別のファイルを読ませると、置き換わらない）。
// 使い方: bun run --cwd dev fix が書き、ワークフローの無いスキルを消す。bun run --cwd dev check は --check を付けて呼び、作った物と入れた物を比べ、違えば失敗する（流れの図の作り方と同じ口）。
// 作った物を git に入れるのは、プラグインで入れた人の手元には作る道具（dev/）が無いため。作った物の印は、頭書きのコメントと .gitattributes。
// 足した訳: 入口のスキルを人が手で書くと、説明がワークフローの定義とスキルの 2 か所になり、ワークフローを足す・消す・名前を替えるたびに、人が合わせることになった（PR #81 のオーナーの指摘）。
// 入れた日: 2026-12-10
// 外す条件: 会話の入口をワークフローごとのスキルにしなくなったとき。
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PLACE } from "../expand/expand";

export const SKILLS = "skills"; // 入口のスキルの置き場
export const SOURCE = "run-workflow"; // 共通の手順。作る元で、作る物ではない
const skillFile = (name: string) => `${SKILLS}/${name}/SKILL.md`;

// 共通の手順の本文。頭書きと、頭の見出しを除いた所から。
function procedure(root: string): string {
  const text = readFileSync(join(root, skillFile(SOURCE)), "utf8");
  const parts = text.split(/^---$/m);
  if (parts.length < 3) throw new Error(`${skillFile(SOURCE)}: 頭書き（--- で囲んだ所）が無い`);
  return parts
    .slice(2)
    .join("---")
    .replace(/^\s*# .*\n+/, "");
}

// 入口のスキル 1 つの字。name はワークフローの名前、description はその定義の description。
export function entry(name: string, description: string, body: string): string {
  const summary = description.replace(/\s+/g, " ").trim();
  const when = `arsenal のワークフロー ${name}。「arsenal で、…して」と頼まれて下の説明に合うときか、${name} を名指しされたときに使う。${summary}`;
  return [
    "---",
    "",
    `name: ${name}`,
    `description: ${JSON.stringify(when)}`,
    "",
    `# 作った物: bun run --cwd dev fix が、${PLACE.workflow}/${name}.yaml の description と ${skillFile(SOURCE)} から作る（engine/entry/entry.ts）。手で直さない。`,
    "",
    "---",
    "",
    `# arsenal のワークフロー \`${name}\` を動かす`,
    "",
    `この手順で動かすワークフローは \`${name}\` で、定義は \`\${CLAUDE_PLUGIN_ROOT}/${PLACE.workflow}/${name}.yaml\` である。`,
    "",
    body.trimEnd(),
    "",
  ].join("\n");
}

// 作る物の全部（根からのパスと字）。
export function entries(root: string): Map<string, string> {
  const body = procedure(root);
  const want = new Map<string, string>();
  for (const file of readdirSync(join(root, PLACE.workflow)).sort()) {
    if (!file.endsWith(".yaml")) continue;
    const name = file.slice(0, -".yaml".length);
    const doc = Bun.YAML.parse(readFileSync(join(root, PLACE.workflow, file), "utf8")) as { description?: unknown };
    if (typeof doc?.description !== "string" || doc.description.trim() === "") throw new Error(`${PLACE.workflow}/${file}: description が無い（入口のスキルの説明に使う）`);
    want.set(skillFile(name), entry(name, doc.description, body));
  }
  return want;
}

// check なら書かずに、入れた物と違うスキルの根からのパスを返す（無い、古い、ワークフローの無いスキル）。
// そうでなければ、書いて、ワークフローの無いスキルを消し、書いたファイルの根からのパスを返す。共通の手順と、置き場のほかのファイルには触らない。
export function entrySkills(root: string, check: boolean): string[] {
  const want = entries(root);
  const have = existsSync(join(root, SKILLS))
    ? readdirSync(join(root, SKILLS))
        .filter((dir) => dir !== SOURCE && existsSync(join(root, skillFile(dir))))
        .map(skillFile)
    : [];
  if (check) return [...new Set([...want.keys(), ...have])].filter((file) => !existsSync(join(root, file)) || readFileSync(join(root, file), "utf8") !== want.get(file)).sort();
  for (const file of have.filter((file) => !want.has(file))) rmSync(join(root, file, ".."), { recursive: true });
  for (const [file, text] of want) {
    mkdirSync(join(root, file, ".."), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return [...want.keys()];
}

if (import.meta.main) {
  const check = process.argv.includes("--check");
  try {
    const files = entrySkills(join(import.meta.dir, "../.."), check);
    if (check && files.length > 0) {
      console.error(
        `${files.join(", ")}: error[entry-matches-workflow]: 会話の入口のスキルが、ワークフローの定義と共通の手順から作った物と合わない（無い、古い、ワークフローの無いスキル）。理由: 入口のスキルは、定義から作る写しで、古いと会話の AI が古い説明で選び、無いワークフローを動かそうとする。`,
      );
      console.error(" = 直し方: bun run --cwd dev fix で作り直し、スキルを commit する。スキルは手で直さない。説明を変えるなら、ワークフローの定義の description を直す。");
      process.exit(1);
    }
    if (!check) for (const file of files) console.log(`書いた: ${file}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
