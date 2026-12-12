// 作業ツリーの状態を、1 つのハッシュにする関数。git の作業ツリーの根で呼ぶ。paths（git のパス）を渡すと、その下だけを見る。空なら全体を見る。
// 見る物: HEAD（paths を渡したときは、HEAD のうち paths の下の中身。paths の外への commit では変わらない）、git status（追跡していないファイルを含む）、HEAD からの差分（index と作業ツリー）、追跡していないファイルの中身
// （シンボリックリンクは指す先の字、フォルダ（入れ子のリポジトリ）は名前だけ）。
// 見ない物: .gitignore などで無視されるファイル、.git/ の中、タグ、ブランチ、stash の一覧（作業ツリーをまたいで共有されるので、ほかの作業ツリーでの操作で変わる）、git の設定、追跡していないファイルの権限の変化（追跡しているファイルの権限は、core.fileMode が false のときだけ見ない）。
// git を呼ぶ関数（git は、許した終了コードの外で投げる。repoRoot は作業ツリーの根）と合わせて、スクリプトが読み込む共有の関数である。Archon が script: で呼ぶ物ではない（置き場は、方式設計書の「置き場と依存の向き」）。
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readlinkSync } from "node:fs";

// ok は失敗に数えない終了コード（git diff --no-index の 1「差がある」、git grep の 1「当たり無し」など）。who は、エラーの頭に付ける呼んだスクリプトの名前（空なら付けない）。
export const git = (args: string[], ok: number[] = [0], who = ""): Buffer => {
  const run = Bun.spawnSync(["git", ...args]);
  if (!ok.includes(run.exitCode)) throw new Error(`${who === "" ? "" : `${who}: `}git ${args.join(" ")}: ${run.stderr.toString().trim()}`);
  return run.stdout;
};
export const repoRoot = () => git(["rev-parse", "--show-toplevel"]).toString().trim();
const content = (file: string): Buffer | string => {
  const kind = lstatSync(file);
  return kind.isSymbolicLink() ? readlinkSync(file) : kind.isDirectory() ? "directory" : readFileSync(file);
};
export function treeHash(paths: string[] = []): string {
  const hash = createHash("sha256");
  for (const args of [
    paths.length === 0 ? ["rev-parse", "HEAD"] : ["ls-tree", "-r", "HEAD", "--", ...paths],
    ["status", "--porcelain=v1", "-z", "--untracked-files=all", "--", ...paths],
    ["diff", "--binary", "HEAD", "--", ...paths],
  ])
    hash.update(git(args)).update("\0");
  for (const file of git(["ls-files", "--others", "--exclude-standard", "-z", "--", ...paths])
    .toString()
    .split("\0")
    .filter(Boolean))
    hash.update(file).update("\0").update(content(file)).update("\0");
  return hash.digest("hex");
}
