// 分野ごとに世界のモデルを使う繰り返しの 1 回分の地図と差を、前の回までの控えに足して、回ごとのファイルに書く。
// 受け取る物: この回の分野（INPUTS_FIELD）、地図のファイルのパス（INPUTS_MAP。形は place-items の頭のコメント）、差のファイルのパス（INPUTS_DIFF。形は diff-models の頭のコメント）、扱う分野の並び（INPUTS_FIELDS）、前の回のこのスクリプトの出力（INPUTS_PREV。最初の回は空）。
// 返す物: path（控えのファイル。中身は { maps: [{ field, map, diff }] }。map と diff はファイルのパス）と、done（扱う分野の全部を控えたか）と round。
// 地図と差のファイルを写してから控える。繰り返しの中のスクリプトは、回によらず同じ名前のファイルに書くので、写さないと、次の回の分野が前の回の地図と差を書き換える（issue #193 で起きた）。
// 控えに、地図と差の中身を入れずにパスだけを書くのは、分野の数だけ並べて渡すと、環境変数 1 つの上限を超えるため（検証 36）。
import { readFileSync } from "node:fs";
import { readRunFile, writeRunFile, writeRunText } from "./run-file";

export type Kept = { field: string; map: string; diff: string };
function fail(why: string): never {
  throw new Error(`keep-map: ${why}`);
}
export function keep(before: Kept[], kept: Kept, fields: string[]) {
  const maps = [...before, kept];
  return { maps, done: maps.length >= fields.length, round: maps.length };
}

if (import.meta.main) {
  const need = (name: string) => process.env[name] || fail(`${name} is not set.`);
  const fields: string[] = JSON.parse(need("INPUTS_FIELDS"));
  const prev = (process.env.INPUTS_PREV ?? "").trim();
  const before = prev === "" ? [] : readRunFile<{ maps: Kept[] }>(JSON.parse(prev).path).maps;
  const at = String(before.length + 1);
  const copy = (name: string, path: string) => writeRunText("fields", `${at}/${name}`, readFileSync(path));
  const diff = copy("diff.json", need("INPUTS_DIFF"));
  const map = copy("map.json", need("INPUTS_MAP"));
  const { maps, done, round } = keep(before, { field: need("INPUTS_FIELD"), map, diff }, fields);
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify({ path: writeRunFile("fields", `round-${round}.json`, { maps }), done, round }));
}
