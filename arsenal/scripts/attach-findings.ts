// 判定が番号で指した指摘を、元の全文に戻し、どの指摘もちょうど 1 回だけ使われたかを確かめる。
// 受け取る物: 判定（INPUTS_JUDGED。JSON の字。units の各まとまりは key と findings を持ち、findings と dropped の 1 件ずつは、目の名前 lens と番号 index で指摘を指す）と、目の名前から目の出力への対応表のファイル（INPUTS_LENSES。パス。番号は、目の出力の findings の中の位置）。
// 返す物: 受け取った判定の、指す所だけを { lens, finding（元の全文） } に替えた値と、misplaced（ちょうど 1 回でなかった物。無ければ、3 つとも空）。
//   missing: まとまりにも、落とした物にも無い指摘（全文）。
//   repeated: 2 回以上出た指摘（全文）と、出た所 places。全文は、出た所のどれにも残す（どこに置くのが正しいかは、ここでは決められないため）。
//   unknown: 存在しない指摘を指した番号と、指した所 place。戻す全文が無いので、指した所からは外す。落とした物なら、訳 why も残す。
// 合わない番号があっても失敗させない。判定は目の結果をまとめる最後の段で、失敗させると、目の指摘と判定の全部が、頼んだ人に届かないため。黙って通さない役は、misplaced が持つ。
// 足した訳: 判定の AI に指摘を書き写させると、指摘が多いときに、写しが縮むか抜けても、成功で終わった（issue #281）。外す条件: 写しても抜けないと確かめたとき。
// 確かめていない事: 判定（INPUTS_JUDGED）が、環境変数 1 つの上限（検証 36 の 131,072 バイト）を超えないか。超えると、このスクリプトは起動できない。過去の 391 回の判定から指摘の写しを除いた大きさは、最大で 87,895 バイトだった（2026-12-24）。扱いは、方式設計書の「決めていない事項」にある。
import { readRunFile } from "./run-file";

type Ref = { lens: string; index: number };
type Judged = { units: { key: string; findings: Ref[] }[]; dropped: (Ref & { why: string })[] };
const fail = (why: string): never => {
  throw new Error(`attach-findings: ${why}`);
};
const judged: Judged = JSON.parse(process.env.INPUTS_JUDGED || fail("INPUTS_JUDGED is not set."));
const lenses = Object.entries(readRunFile<Record<string, { findings: object[] }>>(process.env.INPUTS_LENSES || fail("INPUTS_LENSES is not set.")));
const name = ({ lens, index }: Ref) => `${lens}#${index}`;
const all = new Map(lenses.flatMap(([lens, { findings }]) => findings.map((finding, index) => [name({ lens, index }), { lens, finding, places: [] as string[] }] as const)));
const unknown: (Ref & { place: string })[] = [];
// 指した指摘を全文に戻す。存在しなければ、unknown に入れて外す。
const attach = ({ lens, index, ...rest }: Ref, place: string) => {
  const found = all.get(name({ lens, index }));
  if (!found) {
    unknown.push({ lens, index, place, ...rest });
    return [];
  }
  found.places.push(place);
  return [{ lens, finding: found.finding, ...rest }];
};
const units = judged.units.map((unit) => ({ ...unit, findings: unit.findings.flatMap((ref) => attach(ref, `unit ${unit.key}`)) }));
const dropped = judged.dropped.flatMap((ref) => attach(ref, "dropped"));
const missing = [...all.values()].filter(({ places }) => places.length === 0).map(({ lens, finding }) => ({ lens, finding }));
const repeated = [...all.values()].filter(({ places }) => places.length > 1);
process.stdout.write(JSON.stringify({ ...judged, units, dropped, misplaced: { missing, repeated, unknown } }));
