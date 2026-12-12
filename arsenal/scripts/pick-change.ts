// 比べる変更を 1 つ決め、それを unified diff で書いたファイルのパスを返す（diff_path）。対象のリポジトリの作業ツリーで動く。
// 受け取るのは、指定したパス（INPUTS_PATHS。空白で区切った、リポジトリの根からのパス。空の字なら指定が無い。空白だけの字は、呼ぶ側の条件と食い違うので失敗させる）と、集めた変更の差分のファイルのパス（INPUTS_CHANGE。指定が無いときだけ使う）。
// パスの指定があれば、その下のファイル（追跡している物と、無視されていない追跡していない物）の作業ツリーの中身を、無い所から丸ごと足した差分にして、ARTIFACTS_DIR/pick-change/change.diff に書く。
// すでにある文書や仕組みを、変更と同じ形で読む側に渡すためである。読む側は、ファイルの頭の文で、どちらの差分かを知る。
// 指定が無ければ、INPUTS_CHANGE をそのまま返す。指定が無いのに INPUTS_CHANGE が空なら、失敗させる（比べる物の無いまま進めないため。方式設計書の「設計の考え方」の 3）。
// 指定したパスのどれかにファイルが 1 つも無いときと、差分が空のファイルがあるときは、失敗させる。黙って残りだけで進めると、指定した物の一部を比べずに終わるため。
// 作業ツリーから消した追跡しているファイルは、中身が無いので入れない。中身の読めないファイル（画像など）は、git の 1 行（Binary files ... differ）だけになる。どちらも、ファイルの頭の文に書く。
// 大きさの上限は置かない。範囲は指定する人が絞る。指定した物を読み切れなかった事実は無い（開発ルールの「実際に困った事実があるときだけ足す」）。読み切れない事実が出たら、上限か分け方を足す。
// 差分のファイルの頭の 1 行目、置き場、出力の形は、change-diff.ts の頭のコメントにある。
import { existsSync } from "node:fs";
import { addedDiff, outputChange, writeChange } from "./change-diff";
import { git, repoRoot } from "./tree-hash";

const given = process.env.INPUTS_PATHS ?? "";
if (given !== "" && given.trim() === "") throw new Error("pick-change: the paths are only blanks. Pass paths relative to the repository root, or leave the paths out to use the change.");
const paths = given.split(/\s+/).filter(Boolean);
if (paths.length === 0) {
  const change = (process.env.INPUTS_CHANGE ?? "").trim();
  if (change === "") throw new Error("pick-change: neither paths nor a collected change was given. Pass the paths to compare, or run on a branch with changes.");
  outputChange(change);
} else {
  process.chdir(repoRoot()); // パスは根からなので、根に移る
  const files = (path: string) =>
    git(["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", path], [0], "pick-change")
      .toString()
      .split("\0")
      .filter((file) => file !== "" && existsSync(file));
  const listed = paths.map((path) => ({ path, files: files(path) }));
  const empty = listed.filter((entry) => entry.files.length === 0).map((entry) => entry.path);
  if (empty.length > 0) throw new Error(`pick-change: no file under ${empty.join(", ")} (missing, or ignored by git). Pass paths relative to the repository root.`);
  const all = [...new Set(listed.flatMap((entry) => entry.files))];
  const about = [
    `It holds the files under ${paths.join(", ")} as they are in the working tree, each shown as added whole, so that what exists now is read as the change.`,
    "Files that git ignores, and tracked files deleted from the working tree, are left out. A file git cannot show as text is one line (Binary files ... differ).",
  ];
  writeChange("pick-change", about, all.map((file) => addedDiff("pick-change", file)).join(""));
}
