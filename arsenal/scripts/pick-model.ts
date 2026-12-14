// 分野ごとに地図を作る繰り返しの 1 回で、この回に使う世界のモデル（地図のファイル）を決める。
// 受け取る物: 前の実行が作った地図のファイルのパス（INPUTS_GIVEN。この回の分野の地図が渡されていなければ空）と、この回に作った地図のファイルのパス（INPUTS_BUILT。地図を作る段を飛ばした回は空）。
// 返す物: path（渡された地図があれば、それ。無ければ、この回に作った地図）。どちらも無ければ、失敗させる（地図の無いまま、こちらの断面と突き合わせない）。
function fail(why: string): never {
  throw new Error(`pick-model: ${why}`);
}
export const model = (given: string, built: string) => given || built || fail("no map was given and none was built for this field");

if (import.meta.main) {
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ path: model((process.env.INPUTS_GIVEN ?? "").trim(), (process.env.INPUTS_BUILT ?? "").trim()) }));
}
