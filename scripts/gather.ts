// with: の lenses（INPUTS_LENSES）を受け取り、字を変えずに返す。
// 値を作らない、欠けを埋めない、名前を変えない。名前と値の対応は、呼ぶ側が lenses に書く。形は、呼ぶ側の output_format が確かめる。
const lenses = process.env.INPUTS_LENSES;
if (lenses === undefined) throw new Error("gather: with: lenses was not passed.");
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(lenses);
