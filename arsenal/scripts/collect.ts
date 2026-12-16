// 差分を集める。対象のリポジトリの作業ツリーで動く。受け取るのは BASE_BRANCH、INPUTS_AGAINST、ARTIFACTS_DIR で、差分の範囲は、下で writeChange に渡す about の行に書いた。
// 比べる先のブランチは、INPUTS_AGAINST が空でなければその名前のブランチ、空なら Archon が渡す BASE_BRANCH である。
//   - INPUTS_AGAINST は、ブランチの名前としてだけ読む。空白だけの字、ブランチの名前にならない字、どこにも無い名前は、失敗させる
//     （黙って BASE_BRANCH や別の物と比べないため。方式設計書の「設計の考え方」の 3）。INPUTS_AGAINST を受け取る訳と外す条件は、方式設計書の「動かす場所」にある。
// 差分のファイルの置き場と出力の形は、change-diff.ts の頭のコメントにある。
// 変更が書き換えたか消したファイルの、分かれた所の版を、ARTIFACTS_DIR/collect/before/ の下に、根からと同じパスで書き、差分のファイルの頭でその場所を言う。
// 読む側が、決まりの文書を変更の前の版で読むためである。変更の中で決まりの文書を書き換えると、作業ツリーの版を読むレビューは、変更が自分に許した違反を指摘しない（issue #146）。
//   - 版を git の外で渡すのは、読む側の AI が git を打てない（読むツールだけを持つ）ためである。読む側の全部に要る物ではないので、差分の範囲と同じく、差分のファイルの頭で言う。
//   - 中身はファイルだけを書く。サブモジュール（gitlink）は中身が無いので書かず、頭の文で言う。
//   - 繰り返しの中で回ごとに呼ばれても、前の回のファイルが残らないよう、フォルダを消してから書く（開発ルールの「ファイルの書き手は 1 つのノードだけとし、追記しない」）。
import { rmSync } from "node:fs";
import { addedDiff, diffShape, writeChange } from "./change-diff";
import { runDir, writeRunText } from "./run-file";
import { git as run } from "./tree-hash";

const git = (args: string[], ok = [0]) => run(args, ok, "collect").toString();
process.chdir(git(["rev-parse", "--show-toplevel"]).trim()); // ls-files は今いるフォルダの下しか見ないので、根に移る
const noBase =
  " Archon could not find the base branch: the repository has no remote, or the remote's HEAD points to a branch that does not exist. Fix: add a remote and make its HEAD point to the base branch (on a bare repository, git --git-dir <remote> symbolic-ref HEAD refs/heads/<branch>; on GitHub, the default branch), then check it with git ls-remote --symref origin HEAD.";
const has = (ref: string) => git(["rev-parse", "--verify", "--quiet", ref], [0, 1]) !== "";
const given = process.env.INPUTS_AGAINST ?? "";
const refs = given === "" ? archonBase() : givenBase(given);
function archonBase() {
  const name = process.env.BASE_BRANCH ?? "";
  if (name === "") throw new Error(`collect: BASE_BRANCH is not set.${noBase}`);
  // Archon は作業ツリーをリモートのベースブランチから作る。手元のベースブランチが古いとほかの人の変更が混ざるので、リモートを先に使う。
  return [has(`refs/remotes/origin/${name}`) ? `origin/${name}` : name];
}
// 渡された名前は、origin のブランチと手元のブランチの、あるほうの全部に引く（タグや HEAD などには読み替えない）。全部を git merge-base に渡すと、
// 今のブランチとそれらの共通の祖先のうち最も良い物が返る。片方がもう片方を含むとき（手元が古い、push していない commit が手元にある）は、新しいほうの分かれた所になる。
function givenBase(name: string) {
  if (git(["check-ref-format", "--branch", name], [0, 128]).trim() !== name)
    throw new Error(`collect: the given branch to compare against "${name}" is not a branch name. Pass the name of a branch as it is, such as feature/y.`);
  const found = [`refs/remotes/origin/${name}`, `refs/heads/${name}`].filter(has);
  if (found.length === 0) {
    const hint = name.startsWith("origin/") ? ` Pass the name without origin/ (${name.slice("origin/".length)}).` : " Check the name, or git fetch first if it is only on the remote.";
    throw new Error(`collect: the given branch to compare against ${name} is a branch neither on origin nor in the repository.${hint}`);
  }
  return found;
}
const fork = git(["merge-base", "HEAD", ...refs]).trim();
// 差分の頭には、分かれた所を決めたほうの ref を書く（両方が同じ所なら origin の物）。
const base = refs.find((ref) => git(["merge-base", "HEAD", ref]).trim() === fork) ?? refs[0];
const untracked = git(["ls-files", "--others", "--exclude-standard", "-z"]).split("\0").filter(Boolean);
const diff = [git([...diffShape, fork]), ...untracked.map((file) => addedDiff("collect", file))].join("");
// 変更が無いときは、失敗させる。空の差分を返すと、受け取る側が見る物の無いまま正常に終わり、問題が無いと読まれうるため（方式設計書の「設計の考え方」の 3）。
if (diff === "")
  throw new Error(
    `collect: no change: the working tree is the same as ${base} (${fork}). Start from a branch with changes (--from <branch>) or run on the working tree (--no-worktree).${given === "" ? "" : ` Check that the given branch to compare against ${given} is the branch the current branch was cut from.`}`,
  );
// 書き換えたか消したファイル（名前を変えた物は、元の名前を消した物に数える）の、分かれた所の版を書く。
const before = runDir("collect/before");
rmSync(before, { recursive: true, force: true });
// --raw の記録は「:旧モード 新モード 旧オブジェクト 新オブジェクト 状態」と、パスが -z で区切られて並ぶ。旧モード 160000 はサブモジュールで、中身が無い。
const raw = git(["diff", "--raw", "-z", "--no-abbrev", "--no-renames", "--diff-filter=MDT", fork]).split("\0");
for (let i = 0; i + 1 < raw.length; i += 2) {
  const [oldMode = "", , object = ""] = (raw[i] ?? "").slice(1).split(" ");
  if (oldMode === "160000") continue;
  writeRunText("collect", `before/${raw[i + 1]}`, run(["cat-file", "blob", object], [0], "collect"));
}
writeChange(
  "collect",
  [
    `It is the diff from commit ${fork}, where the current branch forked off ${base}, to the working tree.`,
    "Uncommitted changes and new files that git does not track are included.",
    `Each file the change modifies or deletes is under ${before}, at the same path as from the repository root, as it was at ${fork}; files the change adds are not there, and neither are submodules.`,
  ],
  diff,
);
