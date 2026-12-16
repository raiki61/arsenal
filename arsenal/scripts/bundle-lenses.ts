// 目ごとの出力の対応表（INPUTS_LENSES。目の名前を鍵、目の出力を値にした JSON の字）を読み、同じ表を 1 つの値として返す。値は、目の形の値のまま変えない。
// ワークフローを呼ぶ側が読めるのは、呼んだワークフローの returns の出力 1 つだけなので（Archon の文書 reference/workflow-language.md の「Launching a Separate Governed Run with workflow:」）、目ごとの出力を、鍵で読める 1 つの値にする。目の名前は、表を書く側が決め、このスクリプトは知らない。
// 表が JSON の字でないか、空か、値に目の出力（JSON の物）でない物があれば、失敗させる。読めない値を黙って落とすと、目が見た物が消えるため（方式設計書の「設計の考え方」の 3）。
// 足した訳: 文書のレビューを 1 つのワークフローにまとめ、変更のレビューがそれを呼ぶとき、目ごとの出力を呼ぶ側へ渡すため（issue #222）。外す条件: 呼ぶ側が、呼んだワークフローの中の段の出力を読めるようになったとき。
function fail(why: string): never {
  throw new Error(`bundle-lenses: ${why}`);
}
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = process.env.INPUTS_LENSES ?? "";
let lenses: unknown;
try {
  lenses = JSON.parse(text);
} catch {
  fail(`INPUTS_LENSES is not JSON: ${text.slice(0, 80)}`);
}
if (!isObject(lenses) || Object.keys(lenses).length === 0) fail("INPUTS_LENSES is not a non-empty map of lens names to lens outputs.");
for (const [name, out] of Object.entries(lenses)) {
  if (!isObject(out)) fail(`the output of lens ${name} is not a JSON object.`);
}
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify(lenses));

export {}; // モジュールにして、ほかのスクリプトと名前をぶつけない
