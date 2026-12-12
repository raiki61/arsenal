// スクリプトの出力のうち、変更の大きさにつれて育つ値を、実行ごとのフォルダ（ARTIFACTS_DIR）に JSON のファイルで書き、パスを返す関数と、そのパスから読む関数。
// スクリプトが読み込む、共有の物である。Archon が script: で呼ぶ物ではない（置き場は、方式設計書の「置き場と依存の向き」）。
// 訳: Archon は with: の値を 1 つずつ環境変数（INPUTS_<名前>）でスクリプトに渡し、Linux は環境変数 1 本を 128 KiB までにする。超えると、受け取るスクリプトが起動できない（E2BIG。issue #156）。
// 大きな値はファイルに書いてパスを渡す形は、Archon の文書（reference/variables.md の「Artifact pointers in a result」）にあり、開発ルールの「小さな値は型を付けた JSON で、長い文章はファイルで渡す」とも同じである。
// 外せる条件: Archon が、大きな with: の値を、環境変数のほかの道（ファイルなど）で named script に渡すようになったとき（Archon の issue 5938 が近い）。
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// ARTIFACTS_DIR/<dir>/<name> に value を JSON で書き、そのパスを返す。書き手は呼んだノードだけで、追記しない（開発ルールの「ファイルの書き手は 1 つのノードだけとし、追記しない」）。
export function writeRunFile(dir: string, name: string, value: unknown): string {
  const artifacts = process.env.ARTIFACTS_DIR;
  if (!artifacts) throw new Error(`${dir}: ARTIFACTS_DIR is not set.`);
  const folder = join(artifacts, dir);
  mkdirSync(folder, { recursive: true });
  const path = join(folder, name);
  writeFileSync(path, JSON.stringify(value));
  return path;
}

// writeRunFile が返したパスのファイルを、JSON として読む。what は、パスをどこから受け取ったか（INPUTS_<名前> など）で、パスが空のときの訳に使う。空と読まずに失敗させる。
export function readRunFile<T>(path: string | undefined, what: string): T {
  if (!path) throw new Error(`${what} is not set.`);
  return JSON.parse(readFileSync(path, "utf8")) as T;
}
