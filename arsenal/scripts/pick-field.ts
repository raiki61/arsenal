// 分野ごとに世界のモデルを使う繰り返しの、この回の分野と、その分野の地図を決める。
// 受け取る物: 扱う分野の並び（INPUTS_FIELDS。地図のある分野だけ。split-maps の fields）と、前の回の控えを書いたスクリプトの出力（INPUTS_PREV。keep-map の round を読む。最初の回は空）と、
//   前の実行が作った、分野ごとの地図のファイルのパス（INPUTS_GIVEN。known-fields の maps。渡されなければ空の並び）と、
//   この実行で作った地図（INPUTS_BUILT。分野ごとの field と path の並び。できた地図だけで、作った地図が無ければ空の並び）。
// 返す物: field（この回の分野。前の回までに使った分野の数を、並びの位置にした物）と round（何回めか）と、map（その分野の地図のファイルのパス。渡された地図を先に使う）。
// 前の回で全部の分野を使い終えていれば、繰り返しは止まっているので、ここには来ない。分野が並びに無い回と、分野の地図がどちらにも無い回は、失敗させる（地図の無いまま、こちらの断面と突き合わせない）。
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
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify(pick(fields, done, read("INPUTS_GIVEN"), read("INPUTS_BUILT"))));
}
