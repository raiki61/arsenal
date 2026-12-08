// つなぐコード。ステップの assemble のノードが呼ぶ。決まりは docs/specs/prompt-assembly.md の 3 章が正本。
// with: の値は、Archon が JSON にして INPUTS_<名前> に入れる。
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
