// 分野ごとに世界のモデルを使う繰り返しの、この回の分野と、その分野の地図（ファイルのパス）を決める。
// 受け取る物: 扱う分野の並び（INPUTS_FIELDS。地図のある分野だけ）、前の回の控えを書いたスクリプト（keep-map）の出力（INPUTS_PREV。最初の回は空）、前の実行が作った地図（INPUTS_GIVEN）、この実行で作った地図（INPUTS_BUILT）。
// 地図がどちらにも無い回は、失敗させる（地図の無いまま、こちらの断面と突き合わせない）。
function fail(why: string): never {
  throw new Error(`pick-field: ${why}`);
}
export function pick(fields: string[], done: number, given: { field: string; map: string }[] = [], built: { field: string; path: string }[] = []) {
  const field = fields[done] ?? fail(`no field is left after ${done} of ${fields.length}`);
  const map = given.find((g) => g.field === field)?.map ?? built.find((b) => b.field === field)?.path ?? fail(`no map was given and none was built for the field "${field}"`);
  return { field, round: done + 1, map };
}

if (import.meta.main) {
  const fields: string[] = JSON.parse(process.env.INPUTS_FIELDS || "null") ?? fail("INPUTS_FIELDS is not set.");
  const prev = (process.env.INPUTS_PREV ?? "").trim();
  const done = prev === "" ? 0 : (JSON.parse(prev).round as number);
  const read = (name: string) => JSON.parse(process.env[name] || "[]");
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify(pick(fields, done, read("INPUTS_GIVEN"), read("INPUTS_BUILT"))));
}
