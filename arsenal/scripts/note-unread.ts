// 目の出力（INPUTS_OUTPUT。JSON の字。目が動かなかったときは null）に、報告の届かなかった用事（INPUTS_UNREAD）を書き足して返す。
// AI に「見ていないと書け」と頼まずにここで書くのは、欠けた読みを、問題が無かった読みと読ませないことを、文でなく仕組みで守るためである（方式設計書の「設計の考え方」の 3）。
// 足す字の改行を空白にするのは、scope と reason が 1 行の欄のため。
// 目が動かなかったのに届かなかった用事が無いときは、失敗させる（訳の無い「見ていない」を作らない）。
// 足した訳: 読み役が落ちても、届いた報告で続けるため。外す条件: 落ちた項目を越えて進む呼び出しが無くなったとき。
import { notRun } from "./note-skipped";
import type { Unread } from "./split-reports";

const RETURNED = ["done", "not-applicable", "tool-not-called"] as const;
type Lens = { status: (typeof RETURNED)[number]; reason: string; scope: string; findings: unknown[] };
function fail(why: string): never {
  throw new Error(`note-unread: ${why}`);
}
const isLens = (x: unknown): x is Lens =>
  typeof x === "object" &&
  x !== null &&
  "status" in x &&
  RETURNED.some((status) => status === x.status) &&
  "reason" in x &&
  typeof x.reason === "string" &&
  "scope" in x &&
  typeof x.scope === "string" &&
  "findings" in x &&
  Array.isArray(x.findings);
export function note(output: unknown, unread: Unread[]) {
  const missing = unread
    .map((u) => `the errand "${u.errand}" (its reader returned no report: ${u.why})`)
    .join("; ")
    .replace(/\s+/g, " ");
  if (output === null) return missing === "" ? fail("the lens did not run, but no errand is without a report.") : notRun(`no report came back for these errands: ${missing}`);
  if (!isLens(output)) return fail(`INPUTS_OUTPUT is not a lens output: ${JSON.stringify(output).slice(0, 80)}`);
  return missing === "" ? output : { ...output, scope: `${output.scope} NOT looked at: ${missing}` };
}

if (import.meta.main) {
  const read = (name: string) => JSON.parse(process.env[name] || fail(`${name} is not set.`));
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify(note(read("INPUTS_OUTPUT"), read("INPUTS_UNREAD"))));
}
