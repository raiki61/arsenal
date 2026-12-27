// 変更を unified diff のファイルに書くスクリプトと、そのファイルから変えたパスを読むスクリプトが共有する関数。Archon が script: で呼ぶ物ではない（置き場は、方式設計書の「置き場と依存の向き」）。
// 差分のファイルの頭の 1 行目と、置き場（ARTIFACTS_DIR/<書いたスクリプトの名前>/change.diff）と、出力の形（{ diff_path }）は、スクリプトの側では、ここだけに書く。
import { lstatSync } from "node:fs";
import { writeRunText } from "./run-file";
import { git } from "./tree-hash";

// 差分の形を、使う人の git の設定（色、前置きの a/ と b/、パスの引用）によらず同じにする。差分の字からパスを読む changedPaths が、設定で黙って読み違えないため。
export const diffShape = ["-c", "core.quotePath=false", "diff", "--no-ext-diff", "--no-color", "--src-prefix=a/", "--dst-prefix=b/"];
// git diff --no-index は、差があると終了コード 1 を返すので通す。フォルダ（git ls-files が名前だけを挙げる、入れ子のリポジトリ）と、差分が空の物は、黙って落とさずに失敗させる（方式設計書の「設計の考え方」の 3）。
export const addedDiff = (who: string, file: string): string => {
  if (lstatSync(file).isDirectory()) throw new Error(`${who}: ${file} is a folder that git cannot show as a diff (a nested repository). Ignore it in git, or move it out of the working tree.`);
  const text = git([...diffShape, "--no-index", "--", "/dev/null", file], [0, 1], who).toString();
  if (text === "") throw new Error(`${who}: git diff --no-index ${file} gave no diff.`);
  return text;
};
// 読むのは、ファイルごとの頭の行（diff --git から、@@ までの行）だけにする。中身の行に、頭の行と同じ字がありうるため。
// 名前だけを替えた時は --- と +++ の行が出ず、モードだけを変えた時は、パスの出る行が diff --git だけなので、rename の行と diff --git の行も読む。
export function changedPaths(text: string): Set<string> {
  const paths = new Set<string>();
  let header = false;
  for (const line of text.split("\n")) {
    const head = /^diff --git a\/(.+) b\/(.+)$/.exec(line);
    if (head) {
      header = true;
      if (head[1] !== undefined && head[1] === head[2]) paths.add(head[1]);
      continue;
    }
    if (line.startsWith("@@")) header = false;
    const side = header ? /^(?:--- a\/|\+\+\+ b\/|rename from |rename to )(.+?)\t?$/.exec(line)?.[1] : undefined;
    if (side !== undefined) paths.add(side);
  }
  return paths;
}
export function addedLines(text: string): Map<string, Set<number>> {
  const added = new Map<string, Set<number>>();
  let lines = new Set<number>();
  let next = 0; // 次の行の番号。0 なら、頭の行を読んでいる
  for (const line of text.split("\n")) {
    const hunk = /^@@ -\S+ \+(\d+)/.exec(line);
    if (line.startsWith("diff --git ")) next = 0;
    else if (hunk) next = Number(hunk[1]);
    else if (next === 0) {
      const file = /^\+\+\+ b\/(.+?)\t?$/.exec(line)?.[1];
      if (file !== undefined) {
        lines = new Set();
        added.set(file, lines);
      }
    } else if (line.startsWith("+")) lines.add(next++);
    else if (line.startsWith(" ")) next++;
  }
  return added;
}
// process.exit を呼ばない（訳は run-file.ts の頭）
export const outputChange = (diff_path: string) => process.stdout.write(JSON.stringify({ diff_path }));
// about は、どんな差分かを読む側に言う文。git の diff と patch は、最初の diff の行より前を読み飛ばすので、差分として読める形を壊さない。
export function writeChange(who: string, about: string[], diff: string): void {
  outputChange(writeRunText(who, "change.diff", `${["This file is the change, as a unified diff.", ...about].join("\n")}\n\n${diff}`));
}
