// 守る所（with: の paths。INPUTS_PATHS。空白で区切った、リポジトリの根からのパス）の状態を、1 つのハッシュにして返す（state）。見る物は、tree-hash.ts の頭のコメントにある。
// 守るのは、対象のリポジトリの根に印のファイル（with: の marker。INPUTS_MARKER）があるときだけで、無いときは state を unguarded にする。
// 印があるのに守る所のどれかが無いときは、失敗させる。パスの書き間違いや名前替えで、黙って守らなくならないため。
// with: の before（INPUTS_BEFORE）が空でないときは、今の状態と比べ、違えば失敗させる。書き換えたまま、黙って続けないため。返す値には、受け取った paths と marker も入れる（後で比べる側が、同じ値を写さずに受け取る）。
import { existsSync } from "node:fs";
import { join } from "node:path";
import { git, treeHash } from "./tree-hash";

const fail = (why: string): never => {
  throw new Error(`guard-paths: ${why}`);
};
const root = git(["rev-parse", "--show-toplevel"]).toString().trim();
process.chdir(root);
const paths = process.env.INPUTS_PATHS ?? "";
const marker = process.env.INPUTS_MARKER ?? "";
const list = paths.split(/\s+/).filter(Boolean);
if (list.length === 0 || marker === "") fail("paths and marker must be given.");
const guarded = existsSync(join(root, marker));
const before = process.env.INPUTS_BEFORE ?? "";
const changed = (): never =>
  fail(
    `files under ${list.join(", ")} changed during the run. People maintain them, not the workflow. The changes stay in the working tree: check them with git status and git diff, put them back, and run again.`,
  );
const missing = guarded ? list.filter((path) => !existsSync(join(root, path))) : [];
// 始めの状態を取るときに無いのは、渡したパスの誤り。回の中で無くなったのは、実行中に消されたので、変わったとして扱う。
if (missing.length > 0 && before !== "") changed();
if (missing.length > 0) fail(`${missing.join(", ")} not found although ${marker} is there. Fix the paths given to this node.`);
const state = guarded ? treeHash(list) : "unguarded";
if (before !== "" && before !== state) changed();
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ state, paths, marker }));
