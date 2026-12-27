// 前の実行が返した地図の束（INPUTS_MAPS のパスの文書。形は { maps: [{ field, model }] }。model は地図のファイルの中身で、形は place-items の頭のコメント。渡されなければ空）から、地図のある分野の文（fields）と、分野ごとの地図のファイルのパス（maps）を返す。
// 束が地図を中身ごと持つのは、前の実行の記録が消えた後も、ほかの機械でも使えるようにするため（開発ルールの「ワークフローは、単独で起動できる小さな単位で作る」）。
// 分野の文は、言い直しの段に渡して、同じ分野に字まで同じ文を書かせる。言い回しが実行ごとに違うと、同じ分野の地図を使い回せない（PR #200 の本文の検証 44）。
// 束の形が違えば、AI を呼ぶ前に失敗させる（渡された物と違う地図で黙って進めない）。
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
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify(known((process.env.INPUTS_MAPS ?? "").trim(), readRunFile, existsSync, write)));
}
