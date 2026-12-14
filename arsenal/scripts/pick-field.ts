// 分野ごとに地図を作る繰り返しの、この回の分野を決める。
// 受け取る物: 分野の並び（INPUTS_FIELDS。group-classes の fields）と、前の回の控えを書いたスクリプトの出力（INPUTS_PREV。keep-map の round を読む。最初の回は空）と、
//   前の実行が作った地図の控えのファイルのパス（INPUTS_GIVEN。形は keep-map の頭のコメント。渡されなければ空）。
// 返す物: field（この回の分野。前の回までに地図を作った分野の数を、並びの位置にした物）と round（何回めか）と、map（渡された控えに、字まで同じ分野の地図があれば、そのファイルのパス。無ければ空。空でなければ、この回は地図を作り直さない）。
// 前の回で全部の分野を作り終えていれば、繰り返しは止まっているので、ここには来ない。分野が並びに無い回は、失敗させる。
import { readRunFile } from "./run-file";

function fail(why: string): never {
  throw new Error(`pick-field: ${why}`);
}
export function pick(fields: string[], done: number, given: { field: string; map: string }[] = []) {
  const field = fields[done] ?? fail(`no field is left after ${done} of ${fields.length}`);
  return { field, round: done + 1, map: given.find((g) => g.field === field)?.map ?? "" };
}

if (import.meta.main) {
  const fields: string[] = JSON.parse(process.env.INPUTS_FIELDS || "null") ?? fail("INPUTS_FIELDS is not set.");
  const prev = (process.env.INPUTS_PREV ?? "").trim();
  const done = prev === "" ? 0 : (JSON.parse(prev).round as number);
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  const given = (process.env.INPUTS_GIVEN ?? "").trim();
  process.stdout.write(JSON.stringify(pick(fields, done, given === "" ? [] : readRunFile<{ maps: { field: string; map: string }[] }>(given).maps)));
}
