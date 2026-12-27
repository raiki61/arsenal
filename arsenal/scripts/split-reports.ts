// 用事ごとに読み役を動かした結果（INPUTS_RESULTS。用事 INPUTS_ERRANDS と同じ順で、読み役の報告か、落ちた印）を、報告の届いた用事と、届かなかった用事に分ける。
// 報告のファイル（reports_path）に字下げを付けて書くのは、AI が Read で読むので、長い 1 行にしないため。
// 1 つも届かなくても失敗させない。何も見ていないことを、値（any）で後へ渡すため。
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
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify({ reports_path, unread, any: reports.length > 0 }));
}
