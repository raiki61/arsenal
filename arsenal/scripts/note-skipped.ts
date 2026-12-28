// 目の出力（INPUTS_OUTPUT。JSON の字。目が動かなかったときは null）を、動かなかった目にも値のある形で返す（text。JSON の字）。
// 動かなかった目の値は、形を目の出力の欄にそろえ、status だけを、目が返さない not-run にする（見たうえで当てはまらなかった not-applicable と分けるため）。動かなかった目を、問題が無かった目と読ませないため（方式設計書の「設計の考え方」の 3）。
// 目の出力が JSON の字でなければ、失敗させる。動かなかった目の値に替えると、目が見た物が黙って消えるため。
export const notRun = (why: string) => ({
  status: "not-run" as const,
  reason: `This lens did not run, so nothing was looked at from its viewpoint. Why it did not run: ${why}`,
  scope: "nothing",
  findings: [],
});

if (import.meta.main) {
  const output = process.env.INPUTS_OUTPUT ?? "";
  const why = (process.env.INPUTS_WHY ?? "").trim();
  let value: unknown;
  try {
    value = JSON.parse(output);
  } catch {
    throw new Error(`note-skipped: INPUTS_OUTPUT is not JSON: ${output.slice(0, 80)}. Bind the lens output with { from: <its output>, if_skipped: null }.`);
  }
  if (value === null && why === "") throw new Error("note-skipped: the lens did not run and INPUTS_WHY is empty. Pass why it did not run.");
  const text = JSON.stringify(value ?? notRun(why));
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify({ text }));
}
