// 前の実行が返した地図の束（INPUTS_MAPS のパスの文書。形は { maps: [{ field, model }] }。model は、地図のファイルの中身で、形は place-items の頭のコメント。渡されなければ空）から、
// 地図のある分野の文と、分野ごとの地図のファイルのパスを返す。束は、地図を中身ごと持つ（前の実行のファイルを指さないので、その実行の記録が消えた後も、ほかの機械でも使える。開発ルールの「ワークフローは、単独で起動できる小さな単位で作る」）。
// 地図の中身は、この実行のファイル（ARTIFACTS_DIR/known-fields/<番号>.json）に書いて、パスで渡す（地図は 1 つで約 40 KB あり、環境変数で渡さない。run-file.ts）。
// 分野の文は、言い直しの段に渡して、同じ分野に字まで同じ文を書かせる（分野の文が実行ごとに違う言い回しになると、同じ分野の地図を使い回せない。言い回しが揺れた事実は、PR #200 の本文の検証 44）。
// 束が読めないか、形が違えば、AI を呼ぶ前に失敗させる（渡された物と違う地図で黙って進めない）。
// 返す物: fields（地図のある分野の文。渡されなければ空の並び）と、maps（分野ごとの field と map。この回の分野を決める段が、同じ分野の地図を引く）。
import { existsSync } from "node:fs";
import { readRunFile, writeRunFile } from "./run-file";

type Given = { field?: unknown; model?: { rows?: unknown; items?: unknown } };
function fail(why: string): never {
  throw new Error(`known-fields: ${why}`);
}
export function known(path: string, read: (path: string) => { maps?: Given[] }, exists: (path: string) => boolean, write: (name: string, model: object) => string) {
  if (path === "") return { fields: [], maps: [] };
  if (!exists(path)) fail(`the file of maps does not exist: ${path}`);
  const given = read(path).maps ?? fail(`the file of maps has no maps: ${path}`);
  const maps = given.map(({ field, model }, i) => {
    if (typeof field !== "string" || field === "") fail(`map ${i + 1} of the file of maps names no field: ${path}`);
    if (!Array.isArray(model?.rows) || !Array.isArray(model.items)) fail(`the map of the field "${field}" has no rows or items: ${path}`);
    return { field, map: write(`${i + 1}.json`, model) };
  });
  return { fields: maps.map((m) => m.field), maps };
}

if (import.meta.main) {
  const write = (name: string, model: object) => writeRunFile("known-fields", name, model);
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify(known((process.env.INPUTS_MAPS ?? "").trim(), readRunFile, existsSync, write)));
}
