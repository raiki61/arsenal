// 比べる変更を 1 つ決め、それを unified diff で書いたファイルのパスを返す（diff_path）。対象のリポジトリの作業ツリーで動く。
// 受け取るのは、指定したパス（INPUTS_PATHS。空白で区切った、リポジトリの根からのパス。空なら指定が無い）と、集めた変更の差分のファイルのパス（INPUTS_CHANGE。指定が無いときだけ使う）。
// パスの指定があれば、その下のファイル（追跡している物と、無視されていない追跡していない物）の作業ツリーの中身を、無い所から丸ごと足した差分にして、ARTIFACTS_DIR/pick-change/change.diff に書く。
// すでにある文書や仕組みを、変更と同じ形で読む側に渡すためである。読む側は、ファイルの頭の文で、どちらの差分かを知る。
// 指定が無ければ、INPUTS_CHANGE をそのまま返す。指定が無いのに INPUTS_CHANGE が空なら、失敗させる（比べる物の無いまま進めないため。方式設計書の「設計の考え方」の 3）。
// 指定したパスのどれかにファイルが 1 つも無ければ、失敗させる。黙って残りだけで進めると、指定した物の一部を比べずに終わるため。
// 大きさの上限は置かない。範囲は指定する人が絞る（開発ルールの「実際に困った事実があるときだけ足す」。読み切れなかった事実が出たら見直す）。
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { git, repoRoot } from "./tree-hash";

const paths = (process.env.INPUTS_PATHS ?? "").split(/\s+/).filter(Boolean);
const output = (diff_path: string) => process.stdout.write(JSON.stringify({ diff_path })); // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
if (paths.length === 0) {
  const change = (process.env.INPUTS_CHANGE ?? "").trim();
  if (change === "") throw new Error("pick-change: neither paths nor a collected change was given. Pass the paths to compare, or run on a branch with changes.");
  output(change);
} else {
  process.chdir(repoRoot()); // パスは根からなので、根に移る
  const files = (path: string) =>
    git(["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", path])
      .toString()
      .split("\0")
      .filter((file) => file !== "" && existsSync(file));
  const listed = paths.map((path) => ({ path, files: files(path) }));
  const empty = listed.filter((entry) => entry.files.length === 0).map((entry) => entry.path);
  if (empty.length > 0) throw new Error(`pick-change: no file under ${empty.join(", ")} (missing, outside the repository, or ignored by git). Pass paths relative to the repository root.`);
  const all = [...new Set(listed.flatMap((entry) => entry.files))];
  // git diff --no-index は、差があると終了コード 1 を返すので、それも通す。
  const added = (file: string) => {
    const run = Bun.spawnSync(["git", "diff", "--no-ext-diff", "--no-index", "--", "/dev/null", file]);
    if (run.exitCode !== 0 && run.exitCode !== 1) throw new Error(`pick-change: git diff --no-index ${file}: ${run.stderr.toString().trim()}`);
    return run.stdout.toString();
  };
  // 何の差分かを、ファイルの頭に書く。git の diff と patch は、最初の diff の行より前の文を読み飛ばすので、差分として読める形は壊れない。
  const about = [
    "This file is the change, as a unified diff.",
    `It holds the files under ${paths.join(", ")} as they are in the working tree, each shown as added whole, so that what exists now is read as the change.`,
    "Files that git ignores are left out.",
  ];
  const artifacts = process.env.ARTIFACTS_DIR ?? "";
  if (artifacts === "") throw new Error("pick-change: ARTIFACTS_DIR is not set.");
  const dir = join(artifacts, "pick-change");
  mkdirSync(dir, { recursive: true });
  const diff_path = join(dir, "change.diff");
  writeFileSync(diff_path, `${about.join("\n")}\n\n${all.map(added).join("")}`);
  output(diff_path);
}
