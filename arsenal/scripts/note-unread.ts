// 目の出力に、読み役の報告が届かなかった用事を書き足して返す。受け取るのは、目の出力（INPUTS_OUTPUT。JSON の字。報告が 1 つも無く、目が動かなかったときは null）と、報告の届かなかった用事の並び（INPUTS_UNREAD。用事 errand と、訳 why）。
// 届かなかった用事が無ければ、目の出力をそのまま返す。あれば、見た範囲の欄（scope）の後ろに、見ていない用事と訳を足す。目が動かなかったときは、動かなかったことと訳を書いた値を返す（status は、目が返さない not-run。見たうえで当てはまらなかった not-applicable と分ける）。
// AI に「見ていないと書け」と頼まずにここで書くのは、欠けた読みを、問題が無かった読みと読ませないことを、文でなく仕組みで守るためである（方式設計書の「設計の考え方」の 3）。
// 目の出力が JSON の物でないときと、目が動かなかったのに届かなかった用事が無いときは、失敗させる（訳の無い「見ていない」を作らない）。
import type { Unread } from "./split-reports";

type Lens = { status: string; reason: string; scope: string; findings: unknown[] };
function fail(why: string): never {
  throw new Error(`note-unread: ${why}`);
}
export function note(output: Lens | null, unread: Unread[]): Lens {
  const missing = unread.map((u) => `the errand "${u.errand.replace(/\s+/g, " ")}" (its reader returned no report: ${u.why})`).join("; ");
  if (output === null) {
    if (missing === "") fail("the lens did not run, but every errand has a report.");
    return { status: "not-run", reason: `This lens did not run, so nothing was looked at from its viewpoint. No reader returned a report: ${missing}`, scope: "nothing", findings: [] };
  }
  if (typeof output !== "object" || typeof output.scope !== "string") fail(`INPUTS_OUTPUT is not a lens output: ${JSON.stringify(output).slice(0, 80)}`);
  return missing === "" ? output : { ...output, scope: `${output.scope} NOT looked at: ${missing}` };
}

if (import.meta.main) {
  const read = (name: string) => JSON.parse(process.env[name] || fail(`${name} is not set.`));
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify(note(read("INPUTS_OUTPUT"), read("INPUTS_UNREAD"))));
}
