// 変更を unified diff のファイルに書いて、そのパスを渡すスクリプト（collect と pick-change）が共有する関数。Archon が script: で呼ぶ物ではない（置き場は、方式設計書の「置き場と依存の向き」）。
// 差分のファイルの頭の 1 行目（何のファイルか）と、置き場（ARTIFACTS_DIR/<書いたスクリプトの名前>/change.diff）は、ここに書く（開発ルールの「同じことを 2 か所に書かない」）。
// 出力の形（{ diff_path }）は、ここで書き、受け取るワークフローの output_format が確かめる。
// 長い差分はファイルで、JSON にはパスだけを入れる（開発ルールの「値の渡し方は、型を付けた JSON とファイルの 2 通りにする」）。
import { lstatSync } from "node:fs";
import { writeRunText } from "./run-file";
import { git } from "./tree-hash";

// 1 つのファイルを、無い所から丸ごと足した差分にする。git diff --no-index は、差があると終了コード 1 を返すので通す。
// フォルダ（git ls-files が名前だけを挙げる、入れ子のリポジトリ）と、差分が空の物は、黙って落とさずに失敗させる（方式設計書の「設計の考え方」の 3）。
export const addedDiff = (who: string, file: string): string => {
  if (lstatSync(file).isDirectory()) throw new Error(`${who}: ${file} is a folder that git cannot show as a diff (a nested repository). Ignore it in git, or move it out of the working tree.`);
  const text = git(["diff", "--no-ext-diff", "--no-index", "--", "/dev/null", file], [0, 1], who).toString();
  if (text === "") throw new Error(`${who}: git diff --no-index ${file} gave no diff.`);
  return text;
};
// 差分のファイルのパスを、出力の形で書く。process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
export const outputChange = (diff_path: string) => process.stdout.write(JSON.stringify({ diff_path }));
// 差分を書いて、そのパスを出力する。about は、どんな差分かを読む側に言う文で、共通の 1 行目の後に入る。
// 頭の文は、git の diff と patch が最初の diff の行より前を読み飛ばすので、差分として読める形を壊さない。
export function writeChange(who: string, about: string[], diff: string): void {
  outputChange(writeRunText(who, "change.diff", `${["This file is the change, as a unified diff.", ...about].join("\n")}\n\n${diff}`));
}
