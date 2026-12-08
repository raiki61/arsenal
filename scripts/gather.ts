// with: の eyes（INPUTS_EYES）を受け取り、字を変えずに返す。
// 値を作らない、欠けを埋めない、名前を変えない。名前と値の対応は、呼ぶ側が eyes に書く。形は、呼ぶ側の output_format が確かめる。
const eyes = process.env.INPUTS_EYES;
if (eyes === undefined) throw new Error("gather: with: eyes was not passed.");
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(eyes);
