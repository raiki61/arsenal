// スクリプトの出力のうち、実行の入力につれて育つ値を、実行ごとのフォルダ（ARTIFACTS_DIR）に書き、パスを返す関数と、そのパスから読む関数。
// スクリプトが読み込む、共有の物である。Archon が script: で呼ぶ物ではない（置き場は、方式設計書の「置き場と依存の向き」）。
// 訳と、どの値をファイルにするかは、開発ルールの「値の渡し方は、型を付けた JSON とファイルの 2 通りにする」にある（環境変数の上限で、受け取るスクリプトが起動できない。検証 36）。
// ファイルの形は、書くスクリプトのコードと頭のコメントにあり、読む側は確かめずに読む。
// ファイルで渡す形を外せる条件: Archon が、大きな with: の値を、環境変数のほかの道（ファイルなど）で named script に渡すようになったとき（Archon の issue 5938 が近い）。
// どのスクリプトも、出力を標準出力に書いた後に、process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, sep } from "node:path";

// 返すパスの区切りは、どの OS でも / にする。返すパスは後のノードに渡る文に入るので、Windows の区切り（\）のままだと、同じ実行でも渡る文が OS で変わる（issue #218）。Windows でも、Node と git は / の区切りを読む。
export const slashed = (path: string): string => path.split(sep).join("/");

// 人や AI が書いたパスは、先頭の ./ を落としてから、ほかのパスと比べる。
export const withoutDotSlash = (path: string): string => path.replace(/^(\.\/)+/, "");

// ARTIFACTS_DIR が無いときに投げるのは、空のまま進むと、作業ツリーの中に書いたり消したりするため。
export function runDir(dir: string): string {
  const artifacts = process.env.ARTIFACTS_DIR;
  if (!artifacts) throw new Error(`${dir}: ARTIFACTS_DIR is not set.`);
  return slashed(join(artifacts, dir));
}

// name は、入れ子のパスでもよい。呼ぶ側は、ほかのノードと重ならない dir と name を渡す（開発ルールの「ファイルの書き手は 1 つのノードだけとし、追記しない」）。
export function writeRunText(dir: string, name: string, text: string | Uint8Array): string {
  const path = slashed(join(runDir(dir), name));
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return path;
}

export const writeRunFile = (dir: string, name: string, value: unknown): string => writeRunText(dir, name, JSON.stringify(value));

// AI が Read で読むファイルは、長い 1 行にしないように、字下げを付けて書く。
export const writeRunReadable = (dir: string, name: string, value: unknown): string => writeRunText(dir, name, JSON.stringify(value, null, 2));

export function readRunFile<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}
