// 分野の地図を作る流れの終わりに、できた地図のファイルのパス（INPUTS_BUILT。形は place-items の頭のコメント）を、分野の 1 文（INPUTS_FIELD）と組にして返す。
// どちらかが空なら、失敗させる（地図の無いまま、できたとしない）。
function fail(why: string): never {
  throw new Error(`pick-model: ${why}`);
}
export function model(field: string, built: string) {
  if (field === "") fail("no field was given");
  return { field, path: built || fail(`no map was built for the field "${field}"`) };
}

if (import.meta.main) {
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify(model((process.env.INPUTS_FIELD ?? "").trim(), (process.env.INPUTS_BUILT ?? "").trim())));
}
