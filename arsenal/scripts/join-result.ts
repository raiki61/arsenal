// 分野の地図（INPUTS_MAP のパスのファイル。形は place-items の頭のコメント）と、こちらの断面との差（INPUTS_DIFF のパスのファイル。形は diff-models の頭のコメント。空ならこちらの物が無い）を、1 つの結果にまとめる。
// ワークフローが返せるノードは 1 つなので、差の段が飛ばされたときも地図を返すために置く。
// 返す物: map（読んだ地図に、そのファイルのパス path を足した物）と diff（読んだ差。差が無いときは空の物）。
import { readRunFile } from "./run-file";

function fail(why: string): never {
  throw new Error(`join-result: ${why}`);
}
const path = process.env.INPUTS_MAP || fail("INPUTS_MAP is not set.");
const diffPath = process.env.INPUTS_DIFF ?? fail("INPUTS_DIFF is not set.");
const { path: _, ...diff } = diffPath === "" ? {} : readRunFile<{ path?: string }>(diffPath);
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ map: { path, ...readRunFile<object>(path) }, diff }));
