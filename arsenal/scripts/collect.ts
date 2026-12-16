// 差分を集める。対象のリポジトリの作業ツリーで動く。受け取るのは BASE_BRANCH、INPUTS_BASE、ARTIFACTS_DIR で、差分の範囲は、下で writeChange に渡す about の行に書いた。
// 比べる先の枝は、INPUTS_BASE（空でない枝の名前）があればそれ、無ければ Archon が渡す BASE_BRANCH である（issue #228）。
//   - 困った事実: main に入っていない別の枝の上に乗せた枝を、その場（--no-worktree）で見せると、比べる先が既定の枝になり、下の枝にしか無いほかの人の変更まで差分に入った。
//   - Archon は、1 回ごとに比べる先を替える --base を、--no-worktree と一緒には受けない（ワークツリーを切らないので。Archon の文書 reference/cli.md の「Base branch precedence」）。
//     --config に worktree: を書く道も、Archon が実行の前に断る（同じ文書の --config）。そこで、その場で動かすときの分だけを入力で補う（開発ルールの「Archon に無い機能を、自作で補わない」の 4）。
//   - ワークツリーで動かすときは、--base が BASE_BRANCH を替えるので、入力は要らない。Archon が --no-worktree でも --base を受けるようになったら、INPUTS_BASE と、ワークフローの入力 base を外す。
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
// Archon は作業ツリーをリモートのベースブランチから作る。手元のベースブランチが古いとほかの人の変更が混ざるので、リモートを先に使う。
const noBase =
  " Archon could not find the base branch: the repository has no remote, or the remote's HEAD points to a branch that does not exist. Fix: add a remote and make its HEAD point to the base branch (on a bare repository, git --git-dir <remote> symbolic-ref HEAD refs/heads/<branch>; on GitHub, the default branch), then check it with git ls-remote --symref origin HEAD.";
const given = (process.env.INPUTS_BASE ?? "").trim();
const name = given === "" ? (process.env.BASE_BRANCH ?? "") : given;
if (name === "") throw new Error(`collect: BASE_BRANCH is not set.${noBase}`);
const has = (ref: string) => git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], [0, 1]) !== "";
const base = has(`refs/remotes/origin/${name}`) ? `origin/${name}` : name;
// 渡された枝が無いときは、git の短い字で落とさずに、何が無いかを言う。打ち間違いの枝を、黙って別の物に読み替えないため。
if (!has(base))
  throw new Error(`collect: the base branch ${name} is found neither as origin/${name} nor in the repository. Pass the name of a branch that exists (git fetch first if it is only on the remote).`);
const fork = git(["merge-base", base, "HEAD"]).trim();
const untracked = git(["ls-files", "--others", "--exclude-standard", "-z"]).split("\0").filter(Boolean);
const diff = [git([...diffShape, fork]), ...untracked.map((file) => addedDiff("collect", file))].join("");
// 変更が無いときは、失敗させる。空の差分を返すと、受け取る側が見る物の無いまま正常に終わり、問題が無いと読まれうるため（方式設計書の「設計の考え方」の 3）。
if (diff === "")
  throw new Error(`collect: no change: the working tree is the same as ${base} (${fork}). Start from a branch with changes (--from <branch>) or run on the working tree (--no-worktree).`);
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
