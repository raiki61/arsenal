// 用事ごとに読み役を動かした結果を、報告の届いた用事と、届かなかった用事に分ける。
// 受け取る物: 用事の並び（INPUTS_ERRANDS）と、結果の並び（INPUTS_RESULTS。用事と同じ順で、読み役の報告か、落ちた印 { archon_failed: true, error, status }。印の形は、Archon の文書 reference/workflow-language.md の fan_out の「Join semantics」）。
// 返す物: reports（届いた報告と、その用事）と、unread（届かなかった用事と、その訳 why。1 行にする）と、any（報告が 1 つでも届いたか）。
// 1 つも届かなくても失敗させない。何も見ていないことを、値で後へ渡すため。結果の並びの長さが用事の数と合わないときと、結果が JSON の物でないときは、失敗させる（どの用事の結果かを決められないか、報告として読めない）。
type Failed = { archon_failed: true; error: string; status: "failed" | "cancelled" };
export type Unread = { errand: string; why: string };
function fail(why: string): never {
  throw new Error(`split-reports: ${why}`);
}
const isFailed = (got: object): got is Failed => "archon_failed" in got && got.archon_failed === true;
export function split(errands: string[], results: unknown[]) {
  if (results.length !== errands.length) fail(`${results.length} results came back for ${errands.length} errands`);
  const reports: { errand: string; report: object }[] = [];
  const unread: Unread[] = [];
  errands.forEach((errand, i) => {
    const got = results[i];
    if (typeof got !== "object" || got === null || Array.isArray(got)) fail(`the result at position ${i} is not a report: ${JSON.stringify(got)}`);
    if (isFailed(got)) unread.push({ errand, why: `${got.status}: ${got.error}`.replace(/\s+/g, " ").trim() });
    else reports.push({ errand, report: got });
  });
  return { reports, unread, any: reports.length > 0 };
}

if (import.meta.main) {
  const read = (name: string) => JSON.parse(process.env[name] || "null") ?? fail(`${name} is not set.`);
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify(split(read("INPUTS_ERRANDS"), read("INPUTS_RESULTS"))));
}
