// 判定が番号で指した指摘を、元の全文に戻し、どの指摘もちょうど 1 回だけ使われたかを確かめる。
// 受け取る物: 判定（INPUTS_JUDGED。JSON の字）と、目の名前から目の出力への対応表（INPUTS_LENSES。ファイルのパス）。番号は、目の出力の findings の中の位置。
// 返す物: 番号を全文に替えた判定に、ちょうど 1 回でなかった物 misplaced（どこにも無い指摘 missing、2 回以上出た指摘 repeated、存在しない番号 unknown）を足した値。
// repeated の指摘を、出た所のどれにも残すのは、どこに置くのが正しいかを、ここでは決められないため。
// 合わない番号があっても失敗させない。判定は目の結果をまとめる最後の段で、失敗させると、目の指摘と判定の全部が、頼んだ人に届かないため。黙って通さない役は、misplaced が持つ。
// 足した訳: 判定の AI に指摘を書き写させると、指摘が多いときに、写しが縮むか抜けても、成功で終わった（issue #281）。外す条件: 写しても抜けないと確かめたとき。
// 確かめていない事: 判定が、環境変数 1 つの上限（検証 36）を超えないか。超えると、このスクリプトは起動できない。扱いは、方式設計書の「決めていない事項」にある。
import { readRunFile } from "./run-file";

type Ref = { lens: string; index: number };
export type Judged = { units: { key: string; findings: Ref[] }[]; questions: { question: string; findings: Ref[] }[]; dropped: (Ref & { why: string })[] };
export type Placed<F extends object> = { lens: string; finding: F };
function fail(why: string): never {
  throw new Error(`attach-findings: ${why}`);
}
export function attach<F extends object, J extends Judged>(judged: J, lenses: Record<string, { findings: F[] }>) {
  const name = ({ lens, index }: Ref) => `${lens}#${index}`;
  const all = new Map(Object.entries(lenses).flatMap(([lens, { findings }]) => findings.map((finding, index) => [name({ lens, index }), { lens, finding, places: [] as string[] }] as const)));
  const unknown: (Ref & { place: string })[] = [];
  const put = <R extends Ref>({ lens, index, ...rest }: R, place: string): (Placed<F> & Omit<R, keyof Ref>)[] => {
    const found = all.get(name({ lens, index }));
    if (!found) {
      unknown.push({ lens, index, place, ...rest });
      return [];
    }
    found.places.push(place);
    return [{ lens, finding: found.finding, ...rest }];
  };
  const units = (judged.units as J["units"][number][]).map((unit) => ({ ...unit, findings: unit.findings.flatMap((ref) => put(ref, `unit ${unit.key}`)) }));
  const questions = (judged.questions as J["questions"][number][]).map((question) => ({ ...question, findings: question.findings.flatMap((ref) => put(ref, `question ${question.question}`)) }));
  const dropped = judged.dropped.flatMap((ref) => put(ref, "dropped"));
  const missing = [...all.values()].filter(({ places }) => places.length === 0).map(({ lens, finding }) => ({ lens, finding }));
  const repeated = [...all.values()].filter(({ places }) => places.length > 1);
  return { ...judged, units, questions, dropped, misplaced: { missing, repeated, unknown } };
}

if (import.meta.main) {
  const judged: Judged = JSON.parse(process.env.INPUTS_JUDGED || fail("INPUTS_JUDGED is not set."));
  process.stdout.write(JSON.stringify(attach(judged, readRunFile(process.env.INPUTS_LENSES || fail("INPUTS_LENSES is not set.")))));
}
