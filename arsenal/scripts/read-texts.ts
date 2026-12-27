// 指定したファイル（INPUTS_PATHS。空白で区切った、リポジトリの根からのパス）の文を、AI に届く形で読み、パスと一緒に返す。対象のリポジトリの作業ツリーで動く。
// フォルダを受け取らないのは、読む物を、指定した人が 1 つずつ決めるため。
// Markdown のコメントを除くのは、人のための書き添えで、AI には渡らないため（組み立ての仕様の「部品」）。
// 文をファイルのパスでなく字のまま返すのは、受け取る AI が読むツールを持たないため（訳は、文だけを読むステップの頭のコメント）。
// 読めないパスと、コメントを除くと空になる文は、失敗させる。黙って残りだけで進むと、指定した物の一部を読まずに、読み取りが無いと返るため（方式設計書の「設計の考え方」の 3）。
import { readFileSync, statSync } from "node:fs";
import { repoRoot } from "./tree-hash";

// コメントの形は、組み立てのコードが除く物と同じにする（同じ文を読ませるため）。
const COMMENT = /\n*<!--[\s\S]*?-->/g;
const paths = (process.env.INPUTS_PATHS ?? "").split(/\s+/).filter(Boolean);
if (paths.length === 0) throw new Error("read-texts: no path was given. Pass the files to read, relative to the repository root.");
process.chdir(repoRoot()); // パスは根からなので、根に移る
const read = (path: string): string => {
  if (!statSync(path, { throwIfNoEntry: false })?.isFile()) throw new Error(`read-texts: ${path} is not a file (missing, or a folder). Pass files relative to the repository root.`);
  const text = readFileSync(path, "utf8").replace(COMMENT, "");
  if (text.trim() === "") throw new Error(`read-texts: ${path} has no text once its comments are left out.`);
  return text;
};
const texts = paths.map((path) => ({ path, text: read(path) }));
// process.exit を呼ばない（訳は run-file.ts の頭）
process.stdout.write(JSON.stringify({ texts }));
