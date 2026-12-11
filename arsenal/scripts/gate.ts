// 合否判定。対象のリポジトリ自身の検査のコマンド（with: の command。INPUTS_COMMAND）を、対象の作業ツリーの根で sh に渡して動かし、通らなければ失敗させる。
// 合否は、AI の申告ではなく、このコマンドの終了コードで決める（開発ルールの「合否は、AI の外にある基準で判定する」）。通ったときは、動かしたコマンドを返す。
import { repoRoot } from "./tree-hash";

const command = process.env.INPUTS_COMMAND ?? "";
if (command.trim() === "") throw new Error("gate: no command to run the checks of the target repository. Pass the command that runs them, such as 'bun run check'.");
const run = Bun.spawnSync(["sh", "-c", command], { cwd: repoRoot(), stdout: "pipe", stderr: "pipe" });
if (run.exitCode !== 0) {
  const tail = `${run.stdout.toString()}${run.stderr.toString()}`.trim().split("\n").slice(-20).join("\n");
  // 変更は、作業ツリーに残る。直すか戻すかは、人が決める。
  throw new Error(
    `gate: the checks failed (exit code ${run.exitCode}): ${command}\nAny fixes made so far stay in the working tree. If the checks already failed before the run, fix that first.\n${tail}`,
  );
}
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ command }));
