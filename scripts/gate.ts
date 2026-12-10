// ゲート。対象のリポジトリ自身の検査のコマンド（with: の command。INPUTS_COMMAND）を、対象の作業ツリーの根で sh に渡して動かし、通らなければ失敗させる。
// 合否は、AI の申告ではなく、このコマンドの終了コードで決める（開発ルール 5.2）。通ったときは、動かしたコマンドを返す。
export {}; // 読み込みの無いファイルは、型と変数の名前がほかのスクリプトと同じ所に置かれる（TypeScript の決まり）ので、ファイルごとに分ける

const command = process.env.INPUTS_COMMAND ?? "";
if (command.trim() === "") throw new Error("gate: no command to run the checks of the target repository. Pass the command that runs them, such as 'bun run check'.");
const root = Bun.spawnSync(["git", "rev-parse", "--show-toplevel"]);
if (root.exitCode !== 0) throw new Error(`gate: not in a git repository: ${root.stderr.toString().trim()}`);
const run = Bun.spawnSync(["sh", "-c", command], { cwd: root.stdout.toString().trim(), stdout: "pipe", stderr: "pipe" });
if (run.exitCode !== 0) {
  const tail = `${run.stdout.toString()}${run.stderr.toString()}`.trim().split("\n").slice(-20).join("\n");
  // 変更は、作業ツリーに残る。直すか戻すかは、人が決める。
  throw new Error(
    `gate: the checks failed (exit code ${run.exitCode}) after the fixes of this round: ${command}\nThe changes stay in the working tree. Check whether the checks passed before the run.\n${tail}`,
  );
}
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ command }));
