// 分野の地図を作る流れの終わりに、できた世界のモデル（地図のファイル）を、分野と組にして返す。
// 受け取る物: 分野の 1 文（INPUTS_FIELD）と、崩しにかける繰り返しの最後の回が書いた地図のファイルのパス（INPUTS_BUILT。形は place-items の頭のコメント）。
// 返す物: field と path。どちらかが空なら、失敗させる（地図の無いまま、できたとしない）。
function fail(why: string): never {
  throw new Error(`pick-model: ${why}`);
}
export function model(field: string, built: string) {
  if (field === "") fail("no field was given");
  return { field, path: built || fail(`no map was built for the field "${field}"`) };
}

if (import.meta.main) {
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify(model((process.env.INPUTS_FIELD ?? "").trim(), (process.env.INPUTS_BUILT ?? "").trim())));
}
