// 組み立てのコード。ステップの assemble のノードが呼ぶ。決まりは docs/specs/prompt-assembly.md の「組み立てのコード」が正本。
// 展開で、arsenal/scripts/ と同じ所（展開先の .shared/scripts/）へ写り、そこで単独で動く。外部のパッケージに依存しない（開発ルールの「スクリプト（`arsenal/scripts/`）と組み立てのコード（`engine/assemble/`）は、外部のパッケージに依存させない」）。
// with: の値は、Archon が JSON にして INPUTS_<名前> に入れる。
import { readFileSync } from "node:fs";
import { join } from "node:path";

// 部品のフォルダの名前は、展開（engine/expand/expand.ts）が部品を写す先と同じ字。展開先では単独で動くので、読み込まずに字で持つ（合っていることは、展開した形でこのコードを動かすフィクスチャ〔exec-code〕が確かめる）。
const MATERIALS = "materials";
// 返す欄。with: の同じ名前の欄に並べた部品を、つないで返す。followup（続きの問い）は、with: に書いたステップにだけ返す（決まりは、組み立ての仕様の「ステップの型」）。
export const FIELDS = ["system", "prompt", "followup"] as const;
const OPTIONAL: readonly string[] = ["followup"];
// つないだ文の中の範囲。text を順につなぐと、返す文になる。path のある範囲は部品の本文、無い範囲は、部品の間に挟む字。
export type Part = { path?: string; text: string };
// 部品の中の Markdown のコメント（<!-- … -->）は、人のための書き添えで、AI には渡さない。前の空行ごと取り除く。
const COMMENT = /\n*<!--[\s\S]*?-->/g;
// names の部品を、書いた順に、改行を 1 つ挟んで並べる。つなぎ方は、ここだけが持つ。
export const parts = (pack: string, names: string[]): Part[] =>
  names.flatMap((path, i) => [...(i === 0 ? [] : [{ text: "\n" }]), { path, text: readFileSync(join(pack, MATERIALS, `${path}.md`), "utf8").replace(COMMENT, "") }]);

if (import.meta.main) {
  const env = (name: string): string => {
    const value = process.env[name];
    if (!value) throw new Error(`assemble: ${name} is not set`); // 空の PACK_DIR は、今いるフォルダを指してしまう
    return value;
  };
  const text = (field: string) =>
    parts(env("PACK_DIR"), JSON.parse(env(`INPUTS_${field.toUpperCase()}`)) as string[])
      .map((part) => part.text)
      .join("");
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  const given = FIELDS.filter((field) => !OPTIONAL.includes(field) || process.env[`INPUTS_${field.toUpperCase()}`] !== undefined);
  process.stdout.write(JSON.stringify(Object.fromEntries(given.map((field) => [field, text(field)]))));
}
