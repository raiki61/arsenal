// 守る所（with: の paths。INPUTS_PATHS。空白で区切った git のパス）の状態を、1 つのハッシュにして返す（state）。
// 守るのは、対象のリポジトリの根に印のファイル（with: の marker。INPUTS_MARKER）があるときだけで、無いときは state を unguarded にする。
// with: の before（INPUTS_BEFORE）が空でないときは、今の状態と比べ、違えば失敗させる。書き換えたまま、黙って続けないため。
// 見る物: HEAD、守る所の HEAD からの差分（index と作業ツリー）、守る所の追跡していないファイルの名前と中身。見ない物: 無視されるファイル。
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const git = (args: string[]): Buffer => {
  const run = Bun.spawnSync(["git", ...args]);
  if (run.exitCode !== 0) throw new Error(`guard-paths: git ${args.join(" ")}: ${run.stderr.toString().trim()}`);
  return run.stdout;
};
const root = git(["rev-parse", "--show-toplevel"]).toString().trim();
process.chdir(root);
const paths = (process.env.INPUTS_PATHS ?? "").split(/\s+/).filter(Boolean);
const marker = process.env.INPUTS_MARKER ?? "";
if (paths.length === 0 || marker === "") throw new Error("guard-paths: paths and marker must be given.");
let state = "unguarded";
if (existsSync(join(root, marker))) {
  const hash = createHash("sha256")
    .update(git(["rev-parse", "HEAD"]))
    .update(git(["diff", "--binary", "HEAD", "--", ...paths]));
  for (const file of git(["ls-files", "--others", "--exclude-standard", "-z", "--", ...paths])
    .toString()
    .split("\0")
    .filter(Boolean))
    hash.update(file).update("\0").update(readFileSync(file)).update("\0");
  state = hash.digest("hex");
}
const before = process.env.INPUTS_BEFORE ?? "";
if (before !== "" && before !== state)
  throw new Error(
    `guard-paths: files under ${paths.join(", ")} changed during the run. These are maintained by people, not by the workflow. Check them with git status and git diff, put them back, and run again.`,
  );
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ state }));
