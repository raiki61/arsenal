// 分野ごとに世界のモデルを使う繰り返しの前に、どの分野を扱い（fields）、そのうちどの分野の地図を作るか（build）を決める。
// 受け取る物: 分野の並び（INPUTS_FIELDS）と、前の実行が作った地図のある分野の文（INPUTS_GIVEN。渡されなければ空の並び）。
// 上限の 8 は、問題の種類が 8 つの変更で、種類が全部別の分野に分かれても届く数にした（PR #200 の本文の検証 43）。上限より後の分野の種類は、地図の上の位置の代わりに訳が付く（pair-rows）。
// ここで切るのは、費用と時間が、作る地図の数だけ増えるため。
export const LIMIT = 8;
function fail(why: string): never {
  throw new Error(`list-fields: ${why}`);
}
export function list(fields: string[], given: string[]) {
  const kept = fields.slice(0, LIMIT);
  return { fields: kept, build: kept.filter((field) => !given.includes(field)) };
}

if (import.meta.main) {
  const fields: string[] = JSON.parse(process.env.INPUTS_FIELDS || "null") ?? fail("INPUTS_FIELDS is not set.");
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify(list(fields, JSON.parse(process.env.INPUTS_GIVEN || "[]"))));
}
