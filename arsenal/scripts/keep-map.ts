// 分野の地図を作る繰り返し（compare-world の fields）の 1 回分の地図と差を、前の回までの控えに足して、回ごとのファイルに書く。
// 受け取る物: この回の分野（INPUTS_FIELD）、地図のファイルのパス（INPUTS_MAP。形は place-items の頭のコメント）、差のファイルのパス（INPUTS_DIFF。形は diff-models の頭のコメント）、
//   分野の並び（INPUTS_FIELDS）、前の回のこのスクリプトの出力（INPUTS_PREV。最初の回は空）。
// 返す物: path（ARTIFACTS_DIR/fields/round-<回>.json。中身は { maps: [{ field, map, diff, unstated }] }。map と diff はファイルのパス、unstated は差の書かれていなかった前提）と、
//   done（全部の分野の地図ができたか。繰り返しを止める）と round。
// 地図と差の中身は写さず、パスで控える。1 つの分野で、地図が約 40 KB、差が約 23 KB あり、分野の数だけ並べて渡すと、環境変数 1 本の上限を超える（開発ルールの「値の渡し方は、型を付けた JSON とファイルの 2 通りにする」。上限は検証 36）。
// ファイルは回ごとに新しく書き、前の回のファイルに足さない（開発ルールの「ファイルの書き手は 1 つのノードだけとし、追記しない」）。
import { readRunFile, writeRunFile } from "./run-file";

type Kept = { field: string; map: string; diff: string; unstated: object[] };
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
  const diff = need("INPUTS_DIFF");
  const { maps, done, round } = keep(before, { field: need("INPUTS_FIELD"), map: need("INPUTS_MAP"), diff, unstated: readRunFile<{ unstated: object[] }>(diff).unstated }, fields);
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ path: writeRunFile("fields", `round-${round}.json`, { maps }), done, round }));
}
