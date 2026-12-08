// 対象の作業ツリーの状態を、1 つのハッシュにする。review-change が、目を動かす前と後に呼ぶ。
// 後では、前の値（with: の before。INPUTS_BEFORE）と比べ、違えば失敗させる。目が対象を書き換えたのに、黙って続けないため。
// 見る物: HEAD、git status（追跡していないファイルを含む）、HEAD からの差分（index と作業ツリー）、stash の一覧、追跡していないファイルの中身。
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const git = (args: string[]): Buffer => {
  const run = Bun.spawnSync(["git", ...args]);
  if (run.exitCode !== 0) throw new Error(`tree-state: git ${args.join(" ")}: ${run.stderr.toString().trim()}`);
  return run.stdout;
};
process.chdir(git(["rev-parse", "--show-toplevel"]).toString().trim()); // ls-files は今いるフォルダの下しか見ないので、根に移る
const hash = createHash("sha256");
for (const args of [
  ["rev-parse", "HEAD"],
  ["status", "--porcelain=v1", "-z", "--untracked-files=all"],
  ["diff", "--binary", "HEAD"],
  ["stash", "list"],
])
  hash.update(git(args)).update("\0");
for (const file of git(["ls-files", "--others", "--exclude-standard", "-z"]).toString().split("\0").filter(Boolean)) hash.update(file).update("\0").update(readFileSync(file)).update("\0");
const state = hash.digest("hex");
const before = process.env.INPUTS_BEFORE;
if (before !== undefined && before !== state)
  throw new Error(
    "tree-state: the working tree of the target repository changed while the eyes looked at the change (HEAD, status, diff, stash or untracked files). Check what changed with git status and git stash list, put it back, and run again.",
  );
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ state }));
