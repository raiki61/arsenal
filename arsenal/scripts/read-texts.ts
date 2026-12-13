// 指定したファイルの文を、AI に届く形で読み、パスと一緒に返す（texts。{ path, text } の並び。指定の順）。対象のリポジトリの作業ツリーで動く。
// 受け取るのは、読むファイルのパス（INPUTS_PATHS。空白で区切った、リポジトリの根からのパス）。フォルダは受け取らない。読む物を、指定した人が 1 つずつ決めるため。
// 文は、作業ツリーの今の中身から、Markdown のコメント（<!-- … -->）を前の空行ごと除いた物である。コメントは人のための書き添えで、AI には渡らない（組み立ての仕様の「部品」）。
// 文は、受け取る AI のノードの入力に字のまま入る。受け取る側が読むツールを持たないためで、訳は、文だけを読むステップの頭のコメントにある。
// 次のときは、失敗させる。黙って残りだけで進むと、指定した物の一部を読まずに、読み取りが無いと返るため（方式設計書の「設計の考え方」の 3）。
//   - パスが 1 つも無い（空か、空白だけ）。
//   - どれかのパスが、読めるファイルでない（無い、フォルダ）か、コメントを除くと空になる。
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
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ texts }));
