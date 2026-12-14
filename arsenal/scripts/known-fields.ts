// 前の実行が作った分野ごとの地図の控え（INPUTS_MAPS のパスのファイル。形は keep-map の頭のコメント。渡されなければ空）から、地図のある分野の文と、分野ごとの地図のファイルのパスを返す。
// 分野の文は、言い直しの段に渡して、同じ分野に字まで同じ文を書かせる（分野の文が実行ごとに違う言い回しになると、同じ分野の地図を使い回せない。言い回しが揺れた事実は検証 44）。
// 控えか、控えが指す地図のファイルが読めなければ、AI を呼ぶ前に失敗させる（渡された物と違う地図で黙って進めない）。
// 返す物: fields（地図のある分野の文。渡されなければ空の並び）と、maps（分野ごとの field と map。この回の分野を決める段が、同じ分野の地図を引く）。
import { existsSync } from "node:fs";
import { readRunFile } from "./run-file";

function fail(why: string): never {
  throw new Error(`known-fields: ${why}`);
}
export function known(path: string, read: (path: string) => { maps?: { field: string; map: string }[] }, exists: (path: string) => boolean) {
  if (path === "") return { fields: [], maps: [] };
  if (!exists(path)) fail(`the file of maps does not exist: ${path}`);
  const maps = read(path).maps ?? fail(`the file of maps has no maps: ${path}`);
  for (const m of maps) if (!exists(m.map)) fail(`the map of the field "${m.field}" does not exist: ${m.map}`);
  return { fields: maps.map((m) => m.field), maps: maps.map(({ field, map }) => ({ field, map })) };
}

if (import.meta.main) {
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify(known((process.env.INPUTS_MAPS ?? "").trim(), readRunFile, existsSync)));
}
