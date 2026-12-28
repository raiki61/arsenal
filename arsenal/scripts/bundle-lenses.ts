// 目ごとの出力の対応表（INPUTS_LENSES。JSON の字）を読み、確かめて、変えずに 1 つの値として返す。
// ワークフローを呼ぶ側が読めるのは、呼んだワークフローの returns の出力 1 つだけなので（Archon の文書 reference/workflow-language.md の「Launching a Separate Governed Run with workflow:」）、目ごとの出力を 1 つの値にする（issue #222）。
// 外す条件: 呼ぶ側が、呼んだワークフローの中の段の出力を読めるようになったとき。
// 目の出力でない値があれば失敗させる。黙って落とすと、目が見た物が消えるため（方式設計書の「設計の考え方」の 3）。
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
// process.exit を呼ばない（訳は run-file.ts の頭）
process.stdout.write(JSON.stringify(lenses));

export {}; // モジュールにして、ほかのスクリプトと名前をぶつけない
