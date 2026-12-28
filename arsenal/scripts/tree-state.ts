// 対象の作業ツリーの状態を、1 つのハッシュにして返す（state）。見る物と見ない物は、tree-hash.ts の頭のコメントにある。
// INPUTS_BEFORE が空でなければ、今の状態と比べ、違えば失敗させる。書き換えたのに、黙って続けないため。
// stash に積まれた変更は、作業ツリーから消えるので、status と差分の変化として見つかる。
// Archon のノードの欄 mutates_checkout: false に替えない訳: 宣言したノードと、していないノードか workflow: のノードが同じ層に並ぶと、Archon は層のノードを 1 つずつ動かす（Archon の文書 reference/workflow-language.md のノードの mutates_checkout）。
// 並べて見る目の間に置くと、時間が目の数だけ伸びる。前と後の 2 回だけ比べれば、並べたまま、間の変化を見つけられる。宣言したノードをほかのノードと並べて動かせるようになったら、外してその欄に替える（開発ルールの「Archon に無い機能を、自作で補わない」の 4）。
import { repoRoot, treeHash } from "./tree-hash";

const state = (() => {
  try {
    process.chdir(repoRoot()); // ls-files は今いるフォルダの下しか見ないので、根に移る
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
// process.exit を呼ばない（訳は run-file.ts の頭）
process.stdout.write(JSON.stringify({ state }));
