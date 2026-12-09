// 対象の作業ツリーの状態を、1 つのハッシュにして返す（state）。
// with: の before（INPUTS_BEFORE）が空でないときは、今の状態と比べ、違えば失敗させる。空のとき（前の状態を取るとき）は、比べない。書き換えたのに、黙って続けないため。
// 見る物: HEAD、git status（追跡していないファイルを含む）、HEAD からの差分（index と作業ツリー）、追跡していないファイルの中身
// （シンボリックリンクは指す先の字、フォルダ（入れ子のリポジトリ）は名前だけ）。
// 見ない物: .gitignore などで無視されるファイル、.git/ の中、タグ、ブランチ、stash の一覧（作業ツリーをまたいで共有されるので、ほかの作業ツリーでの操作で変わる）、git の設定、ファイルの権限の変化。
// stash に積まれた変更は、作業ツリーから消えるので、status と差分の変化として見つかる。
// Archon のノードの欄 mutates_checkout: false で足りない分を補う（開発ルール 4.3 の 4）。外す条件: その欄が、HEAD の移動（commit、ブランチの切り替え）も見つけるようになったら（検証 24。Archon への要望 https://github.com/coleam00/Archon/issues/7381）。
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readlinkSync } from "node:fs";

const git = (args: string[]): Buffer => {
  const run = Bun.spawnSync(["git", ...args]);
  if (run.exitCode !== 0) throw new Error(`tree-state: git ${args.join(" ")}: ${run.stderr.toString().trim()}`);
  return run.stdout;
};
const content = (file: string): Buffer | string => {
  try {
    const kind = lstatSync(file);
    return kind.isSymbolicLink() ? readlinkSync(file) : kind.isDirectory() ? "directory" : readFileSync(file);
  } catch (error) {
    throw new Error(`tree-state: cannot read ${file}: ${error instanceof Error ? error.message : String(error)}`);
  }
};
process.chdir(git(["rev-parse", "--show-toplevel"]).toString().trim()); // ls-files は今いるフォルダの下しか見ないので、根に移る
const hash = createHash("sha256");
for (const args of [
  ["rev-parse", "HEAD"],
  ["status", "--porcelain=v1", "-z", "--untracked-files=all"],
  ["diff", "--binary", "HEAD"],
])
  hash.update(git(args)).update("\0");
for (const file of git(["ls-files", "--others", "--exclude-standard", "-z"]).toString().split("\0").filter(Boolean)) hash.update(file).update("\0").update(content(file)).update("\0");
const state = hash.digest("hex");
const before = process.env.INPUTS_BEFORE;
if (before !== undefined && before !== "" && before !== state)
  throw new Error(
    "tree-state: the working tree of the target repository changed since the state given as before was taken (HEAD, status, diff or untracked files). Check what changed with git status and git stash list, put it back, and run again.",
  );
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ state }));
