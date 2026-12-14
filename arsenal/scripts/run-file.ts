// スクリプトの出力のうち、実行の入力につれて育つ値を、実行ごとのフォルダ（ARTIFACTS_DIR）に JSON か字のままのファイルで書き、パスを返す関数と、そのパスから読む関数。
// スクリプトが読み込む、共有の物である。Archon が script: で呼ぶ物ではない（置き場は、方式設計書の「置き場と依存の向き」）。
// 訳と、どの値をファイルにするかは、開発ルールの「値の渡し方は、型を付けた JSON とファイルの 2 通りにする」にある（環境変数の上限で、受け取るスクリプトが起動できない。検証 36）。
// ファイルの形は、書くスクリプトの頭のコメントにあり、読む側は確かめずに読む（前の、環境変数の JSON を読む形も確かめていなかった）。
// 外せる条件: Archon が、大きな with: の値を、環境変数のほかの道（ファイルなど）で named script に渡すようになったとき（Archon の issue 5938 が近い）。
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, sep } from "node:path";

// 返すパスの区切りは、どの OS でも / にする。返すパスは後のノードに渡る文に入るので、Windows の区切り（\）のままだと、同じ実行でも渡る文が OS で変わる（issue #218）。Windows でも、Node と git は / の区切りを読む。
export const slashed = (path: string): string => path.split(sep).join("/");

// ARTIFACTS_DIR/<dir> のパスを返す。ARTIFACTS_DIR が無いときは投げる（空のまま進むと、作業ツリーの中に書いたり消したりするため）。
export function runDir(dir: string): string {
  const artifacts = process.env.ARTIFACTS_DIR;
  if (!artifacts) throw new Error(`${dir}: ARTIFACTS_DIR is not set.`);
  return slashed(join(artifacts, dir));
}

// ARTIFACTS_DIR/<dir>/<name> に text を字のまま書き、そのパスを返す。name は、入れ子のパスでもよい。呼ぶ側は、ほかのノードと重ならない dir と name を渡す（開発ルールの「ファイルの書き手は 1 つのノードだけとし、追記しない」）。
export function writeRunText(dir: string, name: string, text: string | Uint8Array): string {
  const path = slashed(join(runDir(dir), name));
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return path;
}

// ARTIFACTS_DIR/<dir>/<name> に value を JSON で書き、そのパスを返す。
export const writeRunFile = (dir: string, name: string, value: unknown): string => writeRunText(dir, name, JSON.stringify(value));

// path のファイルを、JSON として読む。path が渡されていないときの失敗は、呼ぶ側が自分の fail で出す。
export function readRunFile<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}
