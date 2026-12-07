// 変更を、レビューのステップに渡す形にする本体（review-change の collect。docs/specs/prompt-assembly.md の 7.3）。
// 基準のブランチから分かれた所から、いまの作業ツリーまでの差分を、追跡していない新しいファイルも含めて 1 つのファイルにし、書き込み先の collect/ に書いて、パスを返す。
// 変更が無いときは、失敗させる。空の差分をレビューさせると、「指摘 0 件」として正常に終わり、問題が無いと受け取られるため。
// 実行ツールを知らない。受け取るのは、リポジトリの場所、基準のブランチ、書き込み先だけである。
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export function collect(repo: string, base: string, workDir: string): { base: string; fork: string; diff_path: string } {
  // git diff --no-index は、差があると終了コード 1 を返すので、ok で許す。
  const git = (args: string[], ok = [0]): string => {
    const run = Bun.spawnSync(["git", ...args], { cwd: repo });
    if (!ok.includes(run.exitCode)) throw new Error(`git ${args.join(" ")}: ${run.stderr.toString().trim()}`);
    return run.stdout.toString();
  };
  const fork = git(["merge-base", base, "HEAD"]).trim();
  const untracked = git(["ls-files", "--others", "--exclude-standard", "-z"]).split("\0").filter(Boolean);
  const diff = [git(["diff", "--no-ext-diff", fork]), ...untracked.map((file) => git(["diff", "--no-ext-diff", "--no-index", "--", "/dev/null", file], [0, 1]))].join("");
  if (diff === "")
    throw new Error(`collect: no change to review: the working tree is the same as ${base} (${fork}). Start from a branch with changes (--from <branch>) or run on the working tree (--no-worktree).`);
  // 何の差分かは、このステップが、ファイルの頭に書く（7.2。読む側の部品は、入力の名前と形を知らない）。
  // git の diff と patch は、最初の diff の行より前の文を読み飛ばすので、差分として読める形は壊れない。
  const about = [
    "This file is the change under review, as a unified diff.",
    `It is the diff from commit ${fork}, where the current branch forked off ${base}, to the working tree.`,
    "Uncommitted changes and new files that git does not track are included.",
  ];
  const diff_path = join(workDir, "collect", "change.diff");
  mkdirSync(dirname(diff_path), { recursive: true });
  writeFileSync(diff_path, `${about.join("\n")}\n\n${diff}`);
  return { base, fork, diff_path };
}
