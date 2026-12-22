// 用事ごとに読み役を動かした結果を、報告の届いた用事と、届かなかった用事に分ける。
// 受け取る物: 用事の並び（INPUTS_ERRANDS）と、結果の並び（INPUTS_RESULTS。用事と同じ順で、読み役の報告か、落ちた印。印の形は split-maps.ts の Failed）。
// 返す物: reports_path（届いた報告と、その用事 { errand, report } の並びを書いたファイルのパス）と、unread（届かなかった用事と、その訳 why）と、any（報告が 1 つでも届いたか）。
//   報告は入力につれて育つので、ファイルで渡す（開発ルールの「値の渡し方は、型を付けた JSON とファイルの 2 通りにする」）。AI が Read で読むので、長い 1 行にならないよう、字下げを付けて書く。
// 1 つも届かなくても失敗させない。何も見ていないことを、値で後へ渡すため。結果の並びの長さが用事の数と合わないときと、結果が JSON の物でないときは、失敗させる（どの用事の結果かを決められないか、報告として読めない）。
// 足した訳: 読み役が落ちても、届いた報告で続けるため。外す条件: 落ちた項目を越えて進む呼び出しが無くなったとき。
import { writeRunText } from "./run-file";
import { isFailed } from "./split-maps";

export type Unread = { errand: string; why: string };
function fail(why: string): never {
  throw new Error(`split-reports: ${why}`);
}
export function split(errands: string[], results: unknown[]) {
  if (results.length !== errands.length) fail(`${results.length} results came back for ${errands.length} errands`);
  const reports: { errand: string; report: object }[] = [];
  const unread: Unread[] = [];
  errands.forEach((errand, i) => {
    const got = results[i];
    if (isFailed(got)) unread.push({ errand, why: `${got.status}: ${got.error}` });
    else if (typeof got !== "object" || got === null || Array.isArray(got)) fail(`the result at position ${i} is not a report: ${JSON.stringify(got)}`);
    else reports.push({ errand, report: got });
  });
  return { reports, unread };
}

if (import.meta.main) {
  const read = (name: string) => JSON.parse(process.env[name] || "null") ?? fail(`${name} is not set.`);
  const { reports, unread } = split(read("INPUTS_ERRANDS"), read("INPUTS_RESULTS"));
  const reports_path = writeRunText("split-reports", "reports.json", JSON.stringify(reports, null, 2));
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ reports_path, unread, any: reports.length > 0 }));
}
