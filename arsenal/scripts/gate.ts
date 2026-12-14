// 合否判定。対象のリポジトリ自身の検査のコマンド（with: の command。INPUTS_COMMAND）を、対象の作業ツリーの根で sh に渡して動かし、通らなければ失敗させる。
// 合否は、AI の申告ではなく、このコマンドの終了コードで決める（開発ルールの「合否は、AI の外にある基準で判定する」）。通ったときは、動かしたコマンドを返す。
// 検査を動かす関数（runChecks）と、コマンドが空のときの文（NO_COMMAND）は、ほかのスクリプトも読み込む。
import { repoRoot } from "./tree-hash";

// 出力の末尾として返す行の数。20 行では、出力の頭が切れて原因を読めない失敗があった（issue #204）。検査の出力が長くて読み手が困ったら見直す。
const TAIL_LINES = 100;

// command を、対象の作業ツリーの根で sh に渡して動かし、終了コードと、出力（標準出力と標準エラー出力を、出た順につないだ物）の末尾 TAIL_LINES 行を返す。
// command が空なら、動かさずに null を返す（呼ぶ側が、自分の名前で失敗させる）。
export function runChecks(command: string): { code: number; tail: string } | null {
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
    // 変更は、作業ツリーに残る。直すか戻すかは、人が決める。
    process.stderr.write(
      `gate: the checks failed (exit code ${result.code}): ${command}\nAny fixes made so far stay in the working tree. If the checks already failed before the run, fix that first.\n${result.tail}\n`,
    );
    process.exitCode = 1;
  } else {
    // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
    process.stdout.write(JSON.stringify({ command }));
  }
}
