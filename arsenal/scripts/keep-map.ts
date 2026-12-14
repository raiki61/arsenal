// 分野ごとに世界のモデルを使う繰り返しの 1 回分の地図と差を、前の回までの控えに足して、回ごとのファイルに書く。
// 受け取る物: この回の分野（INPUTS_FIELD）、地図のファイルのパス（INPUTS_MAP。形は place-items の頭のコメント）、差のファイルのパス（INPUTS_DIFF。形は diff-models の頭のコメント）、
//   扱う分野の並び（INPUTS_FIELDS）、前の回のこのスクリプトの出力（INPUTS_PREV。最初の回は空）。
// 地図と差のファイルを、ARTIFACTS_DIR/fields/<回>/ に写し、写したパスを控える。繰り返しの中のスクリプトは、回によらず同じ名前のファイルに書くので、写さないと、次の回の分野が前の回の地図と差を書き換える
//   （困った事実: issue #193 の実行 28af9a93 で、2 つの分野の控えが、どちらも後の分野の差を指した）。
// 返す物: path（ARTIFACTS_DIR/fields/round-<回>.json。中身は { maps: [{ field, map, diff }] }。map と diff は写したファイルのパス）と、
//   done（扱う分野の全部を控えたか。繰り返しを止める）と round。
// 控えのファイルには、地図と差の中身を入れず、パスだけを書く。1 つの分野で、地図が約 40 KB、差が約 23 KB あり、分野の数だけ並べて渡すと、環境変数 1 本の上限を超える（開発ルールの「値の渡し方は、型を付けた JSON とファイルの 2 通りにする」。上限は検証 36）。
// ファイルは回ごとに新しく書き、前の回のファイルに足さない（開発ルールの「ファイルの書き手は 1 つのノードだけとし、追記しない」）。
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
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ path: writeRunFile("fields", `round-${round}.json`, { maps }), done, round }));
}
