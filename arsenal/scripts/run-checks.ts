// 対象のリポジトリ自身の検査のコマンド（with: の command。INPUTS_COMMAND）を、対象の作業ツリーの根で動かし、通ったか（passed）と、出力の末尾を書いたファイルのパス（output_path）を返す。
// 通らなくても失敗しない。合否で止めるのは、合否判定（gate）の役である。失敗させるのは、コマンドが空のときだけ。
// 検査の動かし方は gate と共有し、入口だけを分けた。失敗させるかを引数で切り替えると、1 つの物が引数で枝分かれするため（方式設計書の「設計の考え方」の 2）。
// ファイルは、実行ごとのフォルダの run-checks/output.txt に、出力の末尾を字のまま書く（通ったときも書く）。出力は検査につれて育つので、ファイルで渡す（開発ルールの「値の渡し方は、型を付けた JSON とファイルの 2 通りにする」）。
import { NO_COMMAND, runChecks } from "./gate";
import { writeRunText } from "./run-file";

const result = runChecks(process.env.INPUTS_COMMAND ?? "");
if (result === null) {
  process.stderr.write(`run-checks: ${NO_COMMAND}\n`);
  process.exitCode = 1;
} else {
  const output_path = writeRunText("run-checks", "output.txt", `${result.tail}\n`);
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ passed: result.code === 0, output_path }));
}
