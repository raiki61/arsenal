// 後の段へ渡す変更を 1 つ決め、それを unified diff で書いたファイルのパスを返す（diff_path）。対象のリポジトリの作業ツリーで動く。
// 変更が無い対象（main に入った文書、今ある仕組みの全体）にワークフローをかける入口である（issue #150。オーナーの判断で足した）。
//   - 困った事実: main に入った後の設計書にかけるのに、1 つ前の commit から作業ツリーを切り、今の版を写して足した変更に見せる回り道が要り、消した作業ツリーの Archon の登録が残って次の起動が断られた。
//   - 呼ぶワークフローは、変更を集める段（collect）を、パスの指定が無いときだけ動かし（when:）、この段を all_done で待たせる。この段が、指定のパスか集めた変更の 1 つを後へ渡すので、後の段は変えない。
//   - 集める段に指定の枝を足さないのは、引数で枝分かれするまとめになるため（方式設計書の「設計の考え方」の 2）。
// 受け取るのは、指定したパス（INPUTS_PATHS。空白で区切った、リポジトリの根からのパス。空の字なら指定が無い。空白だけの字は、呼ぶ側の条件と食い違うので失敗させる）と、集めた変更の差分のファイルのパス（INPUTS_CHANGE。指定が無いときだけ使う）。
// 比べる先のブランチ（INPUTS_AGAINST）も受け取る。パスの指定と一緒に空でない字が来たら、失敗させる。指定したパスは比べずに丸ごと足すので、比べる先が黙って効かないため。両方を読むのはこの段だけなので、ここで断る。比べる先を集める段に渡すのは、同じ集め方で比べる先だけが替わる物で、上の、集める段の振る舞いを引数で分ける事には当たらない。INPUTS_AGAINST を受け取る訳と外す条件は、方式設計書の「動かす場所」にある。
// パスは、git のパスの書き方（* や :! など）でなく、字のままで読む（--literal-pathspecs）。
// パスの指定があれば、その下のファイル（追跡している物と、無視されていない追跡していない物）の作業ツリーの中身を、無い所から丸ごと足した差分にして、ARTIFACTS_DIR/pick-change/change.diff に書く。
// すでにある文書や仕組みを、変更と同じ形で読む側に渡すためである。読む側は、ファイルの頭の文で、どちらの差分かを知る。
// 指定が無ければ、INPUTS_CHANGE をそのまま返す。指定が無いのに INPUTS_CHANGE が空なら、失敗させる（渡す物の無いまま進めないため。方式設計書の「設計の考え方」の 3）。
// 次のときも失敗させる。黙って残りだけで進めると、指定した物の一部を見ずに終わるため。
//   - 指定したパスのどれかに、ファイルが 1 つも無い（無いか、git が無視する物だけ）。リポジトリの外を指すパスは、git が断るので失敗する。
//   - 差分にできない物がある（入れ子のリポジトリのフォルダ、差分が空の物）。
// 作業ツリーから消した追跡しているファイルは、中身が無いので入れない。先の無いシンボリックリンクは、消した物に数えず、指す先の字を入れる。
// 中身の読めないファイル（画像など）は、git の 1 行（Binary files ... differ）だけになる。どちらも、ファイルの頭の文に書く。
// 大きさの上限は置かない。範囲は指定する人が絞る。指定した物を読み切れなかった事実は無い（開発ルールの「実際に困った事実があるときだけ足す」）。読み切れない事実が出たら、上限か分け方を足す。
// 差分のファイルの頭の 1 行目、置き場、出力の形は、change-diff.ts の頭のコメントにある。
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
      .filter((file) => file !== "" && lstatSync(file, { throwIfNoEntry: false }) !== undefined); // 消した物を落とす。リンクは、先でなくリンクそのものを見る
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
