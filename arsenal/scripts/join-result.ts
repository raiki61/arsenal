// 分野の地図（INPUTS_MAP のパスのファイル。形は place-items の頭のコメント）と、こちらの断面との差（INPUTS_DIFF のパスのファイル。形は diff-models の頭のコメント。空ならこちらの物が無い）を、1 つの結果にまとめる。
// ワークフローが返せるノードは 1 つなので、差の段が飛ばされたときも地図を返すために置く。
// 返す物: map（地図のファイルのパス path と、分野、観点、作った日、行と区分ごとの項目の id と名前 grid）と、diff（差のファイルのパス path と、書かれていなかった前提 unstated と、差の種類ごとの数 counts。差が無いときは空の物）。
// 地図と差の中身は、ファイルのパスで返し、結果に写さない。地図と差は分野につれて育ち（1 つの分野で、地図が約 40 KB、差が約 23 KB）、
//   変更を世の中の解き方と比べるワークフローは、分野ごとのこの結果を並べてスクリプトに渡すので、写すと環境変数 1 本の上限を超える（開発ルールの「値の渡し方は、型を付けた JSON とファイルの 2 通りにする」。上限は検証 36）。
import { readRunFile } from "./run-file";

type Diff = { path?: string; unstated: object[] } & Record<string, unknown>;
function fail(why: string): never {
  throw new Error(`join-result: ${why}`);
}
export function join(mapPath: string, map: { field: string; viewpoint: string; made: string; grid: object[] }, diffPath: string, diff: Diff | undefined) {
  const { field, viewpoint, made, grid } = map;
  if (!diff) return { map: { path: mapPath, field, viewpoint, made, grid }, diff: {} };
  const { path: _, unstated, ...kinds } = diff;
  const counts = Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, Array.isArray(v) ? v.length : 0]));
  return { map: { path: mapPath, field, viewpoint, made, grid }, diff: { path: diffPath, unstated, counts } };
}

if (import.meta.main) {
  const path = process.env.INPUTS_MAP || fail("INPUTS_MAP is not set.");
  const diffPath = process.env.INPUTS_DIFF ?? fail("INPUTS_DIFF is not set.");
  const result = join(path, readRunFile(path), diffPath, diffPath === "" ? undefined : readRunFile<Diff>(diffPath));
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify(result));
}
