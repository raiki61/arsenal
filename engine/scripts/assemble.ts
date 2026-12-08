// つなぐコード。ステップの assemble のノードが呼ぶ（docs/specs/prompt-assembly.md）。
// with: の system と prompt に書いた部品（facets/ からの、拡張子を除いたパス）を、書いた順に後ろへ足し、
// { system, prompt } の 2 本を返す。部品の間には改行を 1 つ挟む（部品が改行で終わっていれば、空行になる）。値の仕分け、確かめ、字数の上限は持たない。部品の本文は変えない。
// 部品は、展開先の根（Archon が渡す PACK_DIR）の facets/ から読む。with: の値は、Archon が JSON にして INPUTS_<名前> に入れる。
import { readFileSync } from "node:fs";
import { join } from "node:path";

const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`assemble: ${name} is not set`); // 空の PACK_DIR は、今いるフォルダを指してしまう
  return value;
};
const concat = (input: string): string => (JSON.parse(env(`INPUTS_${input}`)) as string[]).map((facet) => readFileSync(join(env("PACK_DIR"), "facets", `${facet}.md`), "utf8")).join("\n");

// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ system: concat("SYSTEM"), prompt: concat("PROMPT") }));
