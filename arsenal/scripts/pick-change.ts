// 後の段へ渡す変更を 1 つ決め、それを unified diff で書いたファイルのパスを返す。対象のリポジトリの作業ツリーで動く。出力の形は、change-diff.ts の頭のコメントにある。
// 変更が無い対象（main に入った文書、今ある仕組みの全体）にワークフローをかける入口である（オーナーの判断、issue #150）。指定したパス（INPUTS_PATHS）の今の中身を、丸ごと足した変更にして、変更と同じ形で読む側に渡す。読む側は、ファイルの頭の文で、どちらの差分かを知る。
//   - 呼ぶワークフローは、変更を集める段を、パスの指定が無いときだけ動かし（when:）、この段を all_done で待たせる。この段が、指定のパスか集めた変更（INPUTS_CHANGE。差分のファイルのパス）の 1 つを後へ渡すので、後の段は変えない。
//   - 集める段に指定の枝を足さないのは、引数で枝分かれするまとめになるため（方式設計書の「設計の考え方」の 2）。
// パスの指定と一緒に、比べる先のブランチ（INPUTS_AGAINST）が来たら、失敗させる。指定したパスは比べずに丸ごと足すので、比べる先が黙って効かないため。両方を読むのはこの段だけなので、ここで断る。
// 空白だけの INPUTS_PATHS は、呼ぶ側の when: の条件と食い違うので失敗させる。ファイルの無いパスも、指定した物の一部を見ずに終わらないように、残りだけで進めずに失敗させる。
// 大きさの上限は置かない。範囲は指定する人が絞る。指定した物を読み切れない事実が出たら、上限か分け方を足す（開発ルールの「実際に困った事実があるときだけ足す」）。
import { lstatSync } from "node:fs";
import { addedDiff, outputChange, writeChange } from "./change-diff";
import { git, repoRoot } from "./tree-hash";

const given = process.env.INPUTS_PATHS ?? "";
const paths = given.split(/\s+/).filter(Boolean);
if (paths.length > 0 && (process.env.INPUTS_AGAINST ?? "") !== "")
  throw new Error("pick-change: both paths and a branch to compare against were given. Given paths are read whole and compared with nothing, so pass either the paths or the branch, not both.");
if (given !== "" && paths.length === 0) throw new Error("pick-change: the paths are only blanks. Pass paths relative to the repository root, or leave the paths out to use the change.");
if (paths.length === 0) {
  const change = (process.env.INPUTS_CHANGE ?? "").trim();
  if (change === "") throw new Error("pick-change: neither paths nor a collected change was given. Pass the paths to look at, or run on a branch with changes.");
  outputChange(change);
} else {
  process.chdir(repoRoot()); // パスは根からなので、根に移る
  const files = (path: string) =>
    git(["--literal-pathspecs", "ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", path], [0], "pick-change")
      .toString()
      .split("\0")
      .filter((file) => file !== "" && lstatSync(file, { throwIfNoEntry: false }) !== undefined); // 作業ツリーから消した物を落とす。先の無いリンクは消した物に数えないので、lstat で見る
  const listed = paths.map((path) => ({ path, files: files(path) }));
  const empty = listed.filter((entry) => entry.files.length === 0).map((entry) => entry.path);
  if (empty.length > 0) throw new Error(`pick-change: no file under ${empty.join(", ")} (missing, or only files git ignores). Pass paths relative to the repository root.`);
  const all = [...new Set(listed.flatMap((entry) => entry.files))];
  const about = [
    `It holds the files under ${paths.join(", ")} as they are in the working tree, each shown as added whole, so that what exists now is read as the change.`,
    "Files that git ignores, and tracked files deleted from the working tree, are left out. A file git cannot show as text is one line (Binary files ... differ).",
  ];
  writeChange("pick-change", about, all.map((file) => addedDiff("pick-change", file)).join(""));
}
