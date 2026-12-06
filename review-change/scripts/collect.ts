// 変更を、レビューのステップに渡す形にする（review-change の collect）。基準のブランチから分かれた所から、いまの作業ツリーまでの差分を
// 作業ディレクトリの collect/ に書き、パスを返す（docs/specs/prompt-assembly.md の 7.3）。差分に入らない、追跡されていない新しいファイルは、パスの一覧で返す。
import { join } from "node:path";

function git(...args: string[]): string {
  const run = Bun.spawnSync(["git", ...args]);
  if (run.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${run.stderr.toString().trim()}`);
  return run.stdout.toString();
}

try {
  const base = process.env.BASE_BRANCH ?? "";
  const fork = git("merge-base", base, "HEAD").trim();
  const diff_path = join(process.env.ARTIFACTS_DIR ?? "", "collect", "change.diff");
  await Bun.write(diff_path, git("diff", "--no-ext-diff", fork));
  const untracked = git("ls-files", "--others", "--exclude-standard", "-z").split("\0").filter(Boolean);
  console.log(JSON.stringify({ base, fork, diff_path, untracked }));
} catch (error) {
  // process.exit() は呼ばない。bun が標準出力を流し切らずに終わるため（Archon の文書）。
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
