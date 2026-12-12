// 差分を集める。対象のリポジトリの作業ツリーで動く。受け取るのは BASE_BRANCH と ARTIFACTS_DIR で、差分の範囲は、下で writeChange に渡す about の行に書いた。
// 差分のファイルの置き場と出力の形は、change-diff.ts の頭のコメントにある。
import { addedDiff, writeChange } from "./change-diff";
import { git as run } from "./tree-hash";

const git = (args: string[], ok = [0]) => run(args, ok, "collect").toString();
process.chdir(git(["rev-parse", "--show-toplevel"]).trim()); // ls-files は今いるフォルダの下しか見ないので、根に移る
// Archon は作業ツリーをリモートのベースブランチから作る。手元のベースブランチが古いとほかの人の変更が混ざるので、リモートを先に使う。
const noBase =
  " Archon could not find the base branch: the repository has no remote, or the remote's HEAD points to a branch that does not exist. Fix: add a remote and make its HEAD point to the base branch (on a bare repository, git --git-dir <remote> symbolic-ref HEAD refs/heads/<branch>; on GitHub, the default branch), then check it with git ls-remote --symref origin HEAD.";
const name = process.env.BASE_BRANCH ?? "";
if (name === "") throw new Error(`collect: BASE_BRANCH is not set.${noBase}`);
const base = git(["rev-parse", "--verify", "--quiet", `refs/remotes/origin/${name}`], [0, 1]) === "" ? name : `origin/${name}`;
const fork = git(["merge-base", base, "HEAD"]).trim();
const untracked = git(["ls-files", "--others", "--exclude-standard", "-z"]).split("\0").filter(Boolean);
const diff = [git(["diff", "--no-ext-diff", fork]), ...untracked.map((file) => addedDiff("collect", file))].join("");
// 変更が無いときは、失敗させる。空の差分を返すと、受け取る側が見る物の無いまま正常に終わり、問題が無いと読まれうるため（方式設計書の「設計の考え方」の 3）。
if (diff === "")
  throw new Error(`collect: no change: the working tree is the same as ${base} (${fork}). Start from a branch with changes (--from <branch>) or run on the working tree (--no-worktree).`);
writeChange(
  "collect",
  [`It is the diff from commit ${fork}, where the current branch forked off ${base}, to the working tree.`, "Uncommitted changes and new files that git does not track are included."],
  diff,
);
