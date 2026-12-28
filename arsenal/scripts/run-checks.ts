// 対象のリポジトリ自身の検査のコマンド（INPUTS_COMMAND）を動かし、通ったか（passed）と、出力の末尾を書いたファイルのパス（output_path）を返す。
// 通らなくても失敗しない。合否で止めるのは、合否判定（gate）の役である。入口を分けたのは、失敗させるかを引数で切り替えると、1 つの物が引数で枝分かれするため（方式設計書の「設計の考え方」の 2）。
import { NO_COMMAND, runChecks } from "./gate";
import { writeRunText } from "./run-file";

const result = runChecks(process.env.INPUTS_COMMAND ?? "");
if (result === null) {
  process.stderr.write(`run-checks: ${NO_COMMAND}\n`);
  process.exitCode = 1;
} else {
  const output_path = writeRunText("run-checks", "output.txt", `${result.tail}\n`);
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify({ passed: result.code === 0, output_path }));
}
