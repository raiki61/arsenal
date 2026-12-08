// 差分を集める。対象のリポジトリで動き、BASE_BRANCH と ARTIFACTS_DIR を受け取り、差分のファイルのパス（diff_path）を返す。差分の範囲は、下の about に書いた。
// 差分は ARTIFACTS_DIR/collect/change.diff に書き、JSON にはパスだけを入れる（開発ルール 2.2）。
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const env = (name: string, why = ""): string => {
  const value = process.env[name];
  if (value === undefined || value === "") throw new Error(`collect: ${name} is not set.${why}`);
  return value;
};
// git diff --no-index は、差があると終了コード 1 を返すので、ok で許す。
const git = (args: string[], ok = [0]): string => {
  const run = Bun.spawnSync(["git", ...args]);
  if (!ok.includes(run.exitCode)) throw new Error(`collect: git ${args.join(" ")}: ${run.stderr.toString().trim()}`);
  return run.stdout.toString();
};
process.chdir(git(["rev-parse", "--show-toplevel"]).trim()); // ls-files は今いるフォルダの下しか見ないので、根に移る
// Archon は作業ツリーをリモートの基準のブランチから作る。手元の基準のブランチが古いとほかの人の変更が混ざるので、リモートを先に使う。
const noBase =
  " Archon could not find the base branch: the repository has no remote, or the remote's HEAD points to a branch that does not exist. Fix: add a remote and make its HEAD point to the base branch (on a bare repository, git --git-dir <remote> symbolic-ref HEAD refs/heads/<branch>; on GitHub, the default branch), then check it with git ls-remote --symref origin HEAD.";
const name = env("BASE_BRANCH", noBase);
const base = git(["rev-parse", "--verify", "--quiet", `refs/remotes/origin/${name}`], [0, 1]) === "" ? name : `origin/${name}`;
const fork = git(["merge-base", base, "HEAD"]).trim();
const untracked = git(["ls-files", "--others", "--exclude-standard", "-z"]).split("\0").filter(Boolean);
const diff = [git(["diff", "--no-ext-diff", fork]), ...untracked.map((file) => git(["diff", "--no-ext-diff", "--no-index", "--", "/dev/null", file], [0, 1]))].join("");
// 変更が無いときは、失敗させる。空の差分をレビューさせると、「指摘 0 件」として正常に終わり、問題が無いと受け取られるため。
if (diff === "")
  throw new Error(`collect: no change to review: the working tree is the same as ${base} (${fork}). Start from a branch with changes (--from <branch>) or run on the working tree (--no-worktree).`);
// 何の差分かを、ファイルの頭に書く。git の diff と patch は、最初の diff の行より前の文を読み飛ばすので、差分として読める形は壊れない。
const about = [
  "This file is the change under review, as a unified diff.",
  `It is the diff from commit ${fork}, where the current branch forked off ${base}, to the working tree.`,
  "Uncommitted changes and new files that git does not track are included.",
];
const dir = join(env("ARTIFACTS_DIR"), "collect");
mkdirSync(dir, { recursive: true });
const diff_path = join(dir, "change.diff");
writeFileSync(diff_path, `${about.join("\n")}\n\n${diff}`);
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ diff_path }));
