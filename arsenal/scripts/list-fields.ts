// 分野ごとに世界のモデルを使う繰り返しの前に、どの分野を扱い、そのうちどの分野の地図を作るかを決める。
// 受け取る物: 分野の並び（INPUTS_FIELDS。group-classes の fields）と、前の実行が作った地図のある分野の文（INPUTS_GIVEN。known-fields の fields。渡されなければ空の並び）。
// 返す物: fields（扱う分野。並びの頭から、上限の数まで）と、build（そのうち、字まで同じ分野の地図が渡されていない分野。地図を作る数は、この長さで決まる）。
// 上限の 8 は、PR #200 の本文の検証 43 の変更（問題の種類が 8 つ）で、種類が全部別の分野に分かれても届く数にした。上限より後の分野の種類は、地図の上の位置の代わりに訳が付く（pair-rows の頭のコメント）。
//   地図を作る費用と時間は、作る分野の数だけ増えるので、数は、地図を作る前のここで切る。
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
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify(list(fields, JSON.parse(process.env.INPUTS_GIVEN || "[]"))));
}
