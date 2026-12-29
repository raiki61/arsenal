// 合否判定。対象のリポジトリ自身の検査のコマンド（INPUTS_COMMAND）を動かし、通らなければ失敗させる。
// 合否は、AI の申告ではなく、このコマンドの終了コードで決める（開発ルールの「合否は、AI の外にある基準で判定する」）。
import { repoRoot } from "./tree-hash";

// 20 行では、出力の頭が切れて原因を読めない失敗があった（issue #204）。検査の出力が長くて読み手が困ったら見直す。
const TAIL_LINES = 100;

// 返り値の null は、command が空で、動かさなかったこと。呼ぶ側が、自分の名前で失敗させる。
export function runChecks(command: string): { code: number | null; tail: string } | null {
  if (command.trim() === "") return null;
  const run = Bun.spawnSync(["sh", "-c", `exec 2>&1\n${command}`], { cwd: repoRoot(), stdout: "pipe" });
  return { code: run.exitCode, tail: run.stdout.toString().trim().split("\n").slice(-TAIL_LINES).join("\n") };
}

export const NO_COMMAND = "no command to run the checks of the target repository. Pass the command that runs them, such as 'bun run check'.";

// 失敗は throw せずに標準エラー出力に書く。throw すると、Bun がこのファイルのソースの行を添え、検査の出力の頭が読みにくくなる（issue #204）。
if (import.meta.main) {
  const command = process.env.INPUTS_COMMAND ?? "";
  const result = runChecks(command);
  if (result === null) {
    process.stderr.write(`gate: ${NO_COMMAND}\n`);
    process.exitCode = 1;
  } else if (result.code !== 0) {
    process.stderr.write(
      `gate: the checks failed (exit code ${result.code}): ${command}\nAny fixes made so far stay in the working tree. If the checks already failed before the run, fix that first.\n${result.tail}\n`,
    );
    process.exitCode = 1;
  } else {
    // process.exit を呼ばない（訳は run-file.ts の頭）
    process.stdout.write(JSON.stringify({ command }));
  }
}
