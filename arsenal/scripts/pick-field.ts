// 分野の地図を作る繰り返し（compare-world の fields）の、この回の分野を決める。
// 受け取る物: 分野の並び（INPUTS_FIELDS。group-classes の fields）と、前の回の地図の控え（INPUTS_PREV。keep-map の出力。最初の回は空）。
// 返す物: field（この回の分野。前の回までに地図を作った分野の数を、並びの位置にした物）と round（何回めか）。
// 前の回で全部の分野を作り終えていれば、繰り返しは止まっているので、ここには来ない。分野が並びに無い回は、失敗させる。
import { readRunFile } from "./run-file";

function fail(why: string): never {
  throw new Error(`pick-field: ${why}`);
}
export function pick(fields: string[], done: number) {
  const field = fields[done] ?? fail(`no field is left after ${done} of ${fields.length}`);
  return { field, round: done + 1 };
}

if (import.meta.main) {
  const fields: string[] = JSON.parse(process.env.INPUTS_FIELDS || "null") ?? fail("INPUTS_FIELDS is not set.");
  const prev = (process.env.INPUTS_PREV ?? "").trim();
  const done = prev === "" ? 0 : readRunFile<{ maps: unknown[] }>(JSON.parse(prev).path).maps.length;
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify(pick(fields, done)));
}
