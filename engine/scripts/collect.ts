// 差分を集める。review-change の collect のノードが呼ぶ。対象のリポジトリ（Archon が動かす場所）で動く。
// 基準のブランチ（Archon が渡す BASE_BRANCH）から分かれた所から、いまの作業ツリーまでの差分を、追跡していない新しいファイルも含めて
// 1 つのファイルにし、Archon が実行ごとに用意する ARTIFACTS_DIR の collect/ に書いて、{ base, fork, diff_path } を返す。
// 長い差分を JSON に入れず、ファイルで渡す（開発ルール 2.2）。
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const env = (name: string): string => {
  const value = process.env[name];
  if (value === undefined || value === "") throw new Error(`collect: ${name} is not set`);
  return value;
};
// git diff --no-index は、差があると終了コード 1 を返すので、ok で許す。
const git = (args: string[], ok = [0]): string => {
  const run = Bun.spawnSync(["git", ...args]);
  if (!ok.includes(run.exitCode)) throw new Error(`collect: git ${args.join(" ")}: ${run.stderr.toString().trim()}`);
  return run.stdout.toString();
};

const base = env("BASE_BRANCH");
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
process.stdout.write(JSON.stringify({ base, fork, diff_path }));
