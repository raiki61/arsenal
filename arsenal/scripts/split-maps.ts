// 分野ごとに地図を作った結果を、地図のできた分野と、できなかった分野に分ける。
// 受け取る物: 扱う分野の並び（INPUTS_FIELDS）と、そのうち地図を作った分野の並び（INPUTS_BUILD）と、作った結果の並び（INPUTS_BUILT。INPUTS_BUILD と同じ順で、分野ごとに、できた地図の field と path か、
//   できなかった印 { archon_failed: true, error, status }。印の形は、Archon の文書 reference/workflow-language.md の fan_out の「Join semantics」）。
// 返す物: fields（扱う分野から、地図のできなかった分野を除いた並び。順は変えない）と、built（できた地図の field と path）と、unmapped（地図のできなかった分野と、その訳 why）。
// 1 つの分野の地図ができなくても、ほかの分野で続ける（オーナーの判断、issue #207）。扱う分野が 1 つも残らなければ、訳を付けて失敗させる（地図の無いまま、こちらの断面と突き合わせない）。
// 結果の並びの長さが作った分野の数と合わないときと、できた地図の分野が同じ位置の分野と違うときも、失敗させる（どの分野の結果かを決められない）。
type Map = { field: string; path: string };
// できなかった印の形と見分け方は、fan_out の結果を読むほかのスクリプトも、ここから引く。
export type Failed = { archon_failed: true; error: string; status: "failed" | "cancelled" };
export type Unmapped = { field: string; why: string };
function fail(why: string): never {
  throw new Error(`split-maps: ${why}`);
}
export const isFailed = (got: unknown): got is Failed => typeof got === "object" && got !== null && "archon_failed" in got && got.archon_failed === true;
export function split(fields: string[], build: string[], results: (Map | Failed)[]) {
  if (results.length !== build.length) fail(`${results.length} results came back for ${build.length} fields to map`);
  const built: Map[] = [];
  const unmapped: Unmapped[] = [];
  build.forEach((field, i) => {
    const got = results[i];
    if (isFailed(got)) unmapped.push({ field, why: `${got.status}: ${got.error}` });
    else if (got?.field !== field) fail(`the result at position ${i} is ${JSON.stringify(got)}, not the map for "${field}"`);
    else built.push(got);
  });
  const kept = fields.filter((field) => !unmapped.some((u) => u.field === field));
  if (kept.length === 0) fail(`no field has a map: ${unmapped.map((u) => `"${u.field}": ${u.why}`).join(" / ") || "no field was given"}`);
  return { fields: kept, built, unmapped };
}

if (import.meta.main) {
  const read = (name: string) => JSON.parse(process.env[name] || "null") ?? fail(`${name} is not set.`);
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify(split(read("INPUTS_FIELDS"), read("INPUTS_BUILD"), read("INPUTS_BUILT"))));
}
