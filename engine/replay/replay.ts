// 実行の再生の入口。実行の番号を受け取り、その実行を流れの図の上で再生する 1 枚の HTML を、標準出力に書く。
// 使い方: bun engine/replay/replay.ts <run-id> > replay.html（置き場所は、使う人が決める。実行ごとの物なので、リポジトリには置かない）
// 実行の記録は、起動スクリプト（engine/launch/arsenal.ts）を通して Archon に聞く（Archon の実行状態の置き場を知っているのは、起動スクリプトだけ）。
// 図は、今のワークフローの定義から組む（実行した時点の定義の写しは、Archon の内部の置き場にしか無いため）。
// 入れた日: 2026-12-10
// 外す条件: Archon が、実行の記録を流れの上で見せる道具を持ったとき。
import { join } from "node:path";
import { build } from "../figure/figure";
import { page } from "./page";
import { type Row, type Run, timeline } from "./timeline";

const repo = join(import.meta.dir, "../..");
const id = process.argv[2];
if (id === undefined || process.argv.length > 3) {
  console.error("usage: bun engine/replay/replay.ts <run-id> > replay.html");
  process.exit(2);
}
// 起動スクリプトに、Archon のコマンドを渡して、標準出力を受け取る。失敗したら、Archon の言い分を出して止める。
const archon = (...args: string[]) => {
  const child = Bun.spawnSync(["bun", join(repo, "engine/launch/arsenal.ts"), ...args], { stdout: "pipe", stderr: "pipe" });
  if (child.exitCode !== 0) {
    console.error(`replay: archon ${args.join(" ")} failed (exit ${child.exitCode}): ${child.stderr.toString().trim() || child.stdout.toString().trim()}`);
    process.exit(1);
  }
  return child.stdout.toString();
};
const run = JSON.parse(archon("workflow", "get", id, "--json", "--verbose")) as Run;
const rows = archon("workflow", "logs", id)
  .split("\n")
  .filter((line) => line.trim() !== "")
  .map((line) => JSON.parse(line) as Row);
try {
  const figure = await build(repo, run.workflow_name);
  process.stdout.write(page(figure, timeline(repo, id, run, rows)));
} catch (error) {
  console.error(`replay: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
globalThis.onmessage = null; // elkjs が置く受け口を外して、自然に終わらせる（engine/figure/figure.ts の終わりと同じ訳）
