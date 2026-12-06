// 変更を、レビューのステップに渡す形にする。基準のブランチから分かれた所から、いまの作業ツリーまでの差分を
// ファイルに書き、パスを返す。差分に入らない、追跡されていない新しいファイルは、パスの一覧で返す。
import { join } from "node:path";

function git(...args: string[]): string {
  const run = Bun.spawnSync(["git", ...args]);
  if (run.exitCode !== 0) {
    console.error(`git ${args.join(" ")}: ${run.stderr.toString().trim()}`);
    process.exit(1);
  }
  return run.stdout.toString();
}

const base = process.env.BASE_BRANCH ?? "";
const fork = git("merge-base", base, "HEAD").trim();
const diff = join(process.env.ARTIFACTS_DIR ?? "", "change.diff");
await Bun.write(diff, git("diff", "--no-ext-diff", fork));
const untracked = git("ls-files", "--others", "--exclude-standard", "-z").split("\0").filter(Boolean);
console.log(JSON.stringify({ base, fork, diff, untracked }));
