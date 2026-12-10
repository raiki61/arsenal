// 対象の作業ツリーの状態を、1 つのハッシュにして返す（state）。見る物と見ない物は、tree-hash.ts の頭のコメントにある。
// with: の before（INPUTS_BEFORE）が空でないときは、今の状態と比べ、違えば失敗させる。空のとき（前の状態を取るとき）は、比べない。書き換えたのに、黙って続けないため。
// stash に積まれた変更は、作業ツリーから消えるので、status と差分の変化として見つかる。
// Archon のノードの欄 mutates_checkout: false は HEAD の移動（commit、ブランチの切り替え）を見ないので、自前で持つ（検証 24。開発ルール 4.3 の 4）。https://github.com/coleam00/Archon/issues/7381 が直ったら、外してその欄に替える。
import { git, treeHash } from "./tree-hash";

const state = (() => {
  try {
    process.chdir(git(["rev-parse", "--show-toplevel"]).toString().trim()); // ls-files は今いるフォルダの下しか見ないので、根に移る
    return treeHash();
  } catch (error) {
    throw new Error(`tree-state: ${error instanceof Error ? error.message : String(error)}`);
  }
})();
const before = process.env.INPUTS_BEFORE;
if (before !== undefined && before !== "" && before !== state)
  throw new Error(
    "tree-state: the working tree of the target repository changed since the state given as before was taken (HEAD, status, diff or untracked files). Check what changed with git status and git stash list, put it back, and run again.",
  );
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ state }));
