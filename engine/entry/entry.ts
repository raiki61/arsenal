// 会話の入口のスキル（skills/<名前>/SKILL.md）を、ワークフローの定義から作る。ワークフロー 1 本に、同じ名前のスキルを 1 つ作る。
// 定義の tags に called-only を持つワークフロー（ほかのワークフローが呼ぶ部品で、会話から単独では選ばせない物）には作らない。tags は、Archon が意味を付けない札の欄である（Archon の文書 reference/workflow-language.md の tags）。
//   札は、呼ばれる側の定義が自分で書き、名前を並べた表は持たない。呼ばれるかどうかでは決めない。ほかのワークフローの段は写さずに呼ぶので、呼ばれるワークフローにも、単独で使う物がある（方式設計書の「ほかのワークフローを呼ぶ」）。
//   足した訳: 地図を作るワークフローを、ほかのワークフローの部品として分けたとき、地図だけを使う事が無いので、入口を作らないとオーナーが決めた（issue #193）。呼ばれるかで決めていたのを、単独でも使う初見の読みのワークフローを呼ぶようにしたとき（issue #222）、札で決める形に替えた。入れた日: 2026-12-15。外す条件: 入口の無いワークフローが無くなったとき。
// 中身は、ワークフローの定義の description（Archon の文書 reference/workflow-language.md: 会話の AI がワークフローを選ぶときに読む欄）と、
// 共通の手順（skills/run-workflow/SKILL.md）の本文をつないだ物である。ここが持つのは、頭の数行の書き方だけで、個別のワークフローの名前も中身も知らない。
// スキルの説明（いつも会話に載る）は、description の最初の段落（何をするかと、いつ使うか）から作り、description の全文は本文（呼ばれたときに載る）に入れる。
// 手順の本文をスキルの中に入れる訳と、選ばなかった案は、方式設計書の「会話からの入口（プラグインとスキル）」 にある。
// 使い方: bun run --cwd dev fix が書き、ワークフローの無いスキルを消す。bun run --cwd dev check は --check を付けて呼び、作った物と入れた物を比べ、違えば失敗する（流れの図の作り方と同じ口）。
// 作った物を git に入れるのは、プラグインで入れた人の手元には作る道具（dev/）が無いため。作った物の印は、頭書きのコメントと .gitattributes。
// 足した訳: 入口のスキルを人が手で書くと、説明がワークフローの定義とスキルの 2 か所になり、ワークフローを足す・消す・名前を替えるたびに、人が合わせることになった（PR #81 のオーナーの指摘）。
// 入れた日: 2026-12-10
// 外す条件: 会話の入口をワークフローごとのスキルにしなくなったとき。
// 説明の長さの検査（entry-description-fits）: 作ったスキルの説明が、Agent Skills の上限（1,024 字。Anthropic の文書 agent-skills/best-practices の「YAML frontmatter requirements」）を超えたら、作らずに止める。
//   根拠の事実: description の全文を説明にしていた間、1,536 字を超えた 2 本（約 1,600 字と約 1,780 字）の説明が、Claude Code のスキルの一覧で途中で切れ、
//   切れた先の「推測しない」などの指示が一覧から消えていた（Claude Code の文書 skills の「Skill descriptions are cut short」: 1 件 1,536 字で切る）。入れた日: 2026-12-11
//   外す条件: スキルの説明の長さに上限が無くなったとき。
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ARSENAL, NAME, PLACE } from "../expand/expand";

const WORKFLOWS = `${ARSENAL}/${PLACE.workflow}`; // ワークフローの定義の置き場の、根からのパス

const SKILLS = "skills"; // 入口のスキルの置き場
const LIMIT = 1024; // スキルの説明の上限の字数（頭のコメントの entry-description-fits）
const SOURCE = "run-workflow"; // 共通の手順。作る元で、作る物ではない
const CALLED_ONLY = "called-only"; // 入口を作らない札（頭のコメント）
const skillFile = (name: string) => `${SKILLS}/${name}/SKILL.md`;

// 共通の手順の本文。頭書きと、頭の見出しを除いた所から。
function procedure(root: string): string {
  const text = readFileSync(join(root, skillFile(SOURCE)), "utf8");
  const body = text.replace(/^---\n[\s\S]*?\n---\n/, "");
  if (body === text) throw new Error(`${skillFile(SOURCE)}: 頭書き（--- で囲んだ所）が無い`);
  return body.replace(/^\s*# .*\n+/, "");
}

// description を段落に分け、段落ごとに空白をまとめた物。段落は、読んだ後の字の改行で区切る（定義の >- では、空行が改行になり、ほかの行の替わり目は空白になる）。
// 最初の段落が、何をするかと、いつ使うか（頼み方の例）である。
const paragraphs = (description: string) =>
  description
    .trim()
    .split(/\n+/)
    .map((part) => part.replace(/\s+/g, " ").trim());

// 入口のスキル 1 つの字。name はワークフローの名前、file は定義のファイル、description はその定義の description。
function entry(name: string, file: string, description: string, body: string): string {
  const parts = paragraphs(description);
  const when = `arsenal のワークフロー ${name}。${parts[0]}`; // 説明は最初の段落だけ。細かい事（起動のオプション、返す物、失敗する条件）は、本文に入れる全文で読ませる
  const length = [...when].length;
  if (length > LIMIT)
    throw new Error(
      `${WORKFLOWS}/${file}: error[entry-description-fits]: description の最初の段落から作る入口のスキルの説明が ${length} 字で、上限の ${LIMIT} 字を超える。理由: スキルの説明は、いつも会話に載り、上限を超えると切れて、切れた先が会話の AI に届かない。\n = 直し方: description の最初の段落には、何をするかと、いつ使うか（頼み方の例）だけを書き、起動のオプション、返す物、失敗する条件は、空行の後の段落に移す（全文はスキルの本文に入る）。`,
    );
  return [
    "---",
    "",
    `name: ${name}`,
    `description: ${JSON.stringify(when)}`,
    "",
    `# 作った物: bun run --cwd dev fix が、${WORKFLOWS}/${name}.yaml の description と ${skillFile(SOURCE)} から作る（engine/entry/entry.ts）。手で直さない。`,
    "",
    "---",
    "",
    `# arsenal のワークフロー \`${name}\` を動かす`,
    "",
    `この手順で動かすワークフローは \`${name}\` で、定義は \`\${CLAUDE_PLUGIN_ROOT}/${WORKFLOWS}/${name}.yaml\` である。定義の \`description\` の全文は、次のとおりである。`,
    "",
    "```text",
    parts.join("\n\n"),
    "```",
    "",
    body.trimEnd(),
    "",
  ].join("\n");
}

// 作る物の全部（根からのパスと字）。
function entries(root: string): Map<string, string> {
  const body = procedure(root);
  const want = new Map<string, string>();
  const docs = readdirSync(join(root, WORKFLOWS))
    .sort()
    .flatMap((file) => {
      const name = file.match(NAME)?.[1];
      if (name === undefined) return []; // 名前の決まりに合わない物は、展開が止める
      return [{ name, file, doc: Bun.YAML.parse(readFileSync(join(root, WORKFLOWS, file), "utf8")) as { description?: unknown; tags?: unknown } }];
    });
  for (const { name, file, doc } of docs) {
    if (Array.isArray(doc?.tags) && doc.tags.includes(CALLED_ONLY)) continue; // 呼ばれる部品だけのワークフロー（頭のコメント）
    if (typeof doc?.description !== "string" || doc.description.trim() === "") throw new Error(`${WORKFLOWS}/${file}: description が無い（入口のスキルの説明に使う）`);
    want.set(skillFile(name), entry(name, file, doc.description, body));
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
