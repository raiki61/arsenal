// 変更を、レビューのステップに渡す形にする（review-change の collect）。基準のブランチから分かれた所から、いまの作業ツリーまでの差分を、
// 追跡していない新しいファイルも含めて 1 つのファイルにし、作業ディレクトリの collect/ に書いて、パスを返す（docs/specs/prompt-assembly.md の 7.3）。
// 変更が無いときは、失敗させる。空の差分をレビューさせると、「指摘 0 件」として正常に終わり、問題が無いと受け取られるため。
import { join } from "node:path";

// git diff --no-index は、差があると終了コード 1 を返すので、ok で許す。
function git(args: string[], ok = [0]): string {
  const run = Bun.spawnSync(["git", ...args]);
  if (!ok.includes(run.exitCode)) throw new Error(`git ${args.join(" ")}: ${run.stderr.toString().trim()}`);
  return run.stdout.toString();
}

try {
  const base = process.env.BASE_BRANCH ?? "";
  const fork = git(["merge-base", base, "HEAD"]).trim();
  const untracked = git(["ls-files", "--others", "--exclude-standard", "-z"]).split("\0").filter(Boolean);
  const diff = [git(["diff", "--no-ext-diff", fork]), ...untracked.map((file) => git(["diff", "--no-ext-diff", "--no-index", "--", "/dev/null", file], [0, 1]))].join("");
  if (diff === "")
    throw new Error(`collect: no change to review: the working tree is the same as ${base} (${fork}). Start from a branch with changes (--from <branch>) or run on the working tree (--no-worktree).`);
  // 何の差分かは、このステップが、ファイルの頭に書く（docs/specs/prompt-assembly.md の 7.2。読む側の部品は、入力の名前と形を知らない）。
  // git の diff と patch は、最初の diff の行より前の文を読み飛ばすので、差分として読める形は壊れない。
  const about = [
    "This file is the change under review, as a unified diff.",
    `It is the diff from commit ${fork}, where the current branch forked off ${base}, to the working tree.`,
    "Uncommitted changes and new files that git does not track are included.",
  ];
  const diff_path = join(process.env.ARTIFACTS_DIR ?? "", "collect", "change.diff");
  await Bun.write(diff_path, `${about.join("\n")}\n\n${diff}`);
  console.log(JSON.stringify({ base, fork, diff_path }));
} catch (error) {
  // process.exit() は呼ばない。bun が標準出力を流し切らずに終わるため（Archon の文書）。
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
