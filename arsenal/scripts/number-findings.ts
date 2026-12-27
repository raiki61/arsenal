// 目ごとの出力を受け取り、指摘の 1 件ずつに、目の名前（lens）と、その目の findings の中の位置（index。0 から）を付けて並べる。指摘を読む AI は、この 2 つで指摘を指す。AI に配列の位置を数えさせると、無い番号を指した（検証 30）。
// 受け取る物: 目の名前の並び（INPUTS_NAMES。JSON の並び。名前は英小文字とハイフン）と、名前ごとの目の出力（INPUTS_<名前>。大文字にし、ハイフンを _ にした名前。JSON の字で、指摘の並び findings を持つ）。
//   1 つの対応表にまとめずに、目ごとに分けて受け取るのは、環境変数 1 つの上限（検証 36）を、目の出力の合計が超えるためである（過去の実行の合計の最大は 319,900 バイト、1 つの目の最大は 98,890 バイト。2026-12-24）。
// 返す物: findings（番号を付けた指摘の並び）、lenses（目の名前ごとの、指摘のほかの欄。何を見て、何を見ていないかを言う）、path（目の名前から、受け取った出力そのままへの対応表を JSON で書いたファイル。番号から元の指摘を引く）。
// 名前を挙げた目の出力が無いか、指摘の並びを持たないか、名前を挙げていない目の出力を受け取ったら、失敗させる（目が見た物を、黙って落とさないため）。
//   名前を挙げていない目の出力は、INPUTS_ で始まる値のうち、JSON の物で、指摘の並び findings を持つ物で見分ける。名前だけで見分けないのは、Archon が、ワークフローの入力も INPUTS_ で始まる名前で渡すためである（Archon の文書 reference/workflow-language.md）。
import { writeRunFile } from "./run-file";

function fail(why: string): never {
  throw new Error(`number-findings: ${why}`);
}
const names: string[] = JSON.parse(process.env.INPUTS_NAMES || "[]");
if (names.length === 0) fail("INPUTS_NAMES is not set or empty.");
const keyOf = (name: string) => `INPUTS_${name.toUpperCase().replaceAll("-", "_")}`;
const hasFindings = (text: string) => {
  try {
    return Array.isArray(JSON.parse(text)?.findings);
  } catch {
    return false; // JSON の字でない値は、目の出力ではない
  }
};
const listed = new Set(names.map(keyOf));
const unlisted = Object.entries(process.env).filter(([key, value]) => key.startsWith("INPUTS_") && !listed.has(key) && hasFindings(value ?? ""));
if (unlisted.length > 0) fail(`lens outputs whose names are not in INPUTS_NAMES: ${unlisted.map(([key]) => key).join(", ")}.`);
const outputs = names.map((name): [string, { findings: object[] }] => {
  const key = keyOf(name);
  const output = JSON.parse(process.env[key] || fail(`${key} is not set.`));
  return Array.isArray(output?.findings) ? [name, output] : fail(`${key} has no findings list.`);
});
const findings = outputs.flatMap(([lens, output]) => output.findings.map((finding, index) => ({ ...finding, lens, index })));
const lenses = Object.fromEntries(outputs.map(([lens, { findings: _, ...rest }]) => [lens, rest]));
const path = writeRunFile("number-findings", "lenses.json", Object.fromEntries(outputs));
process.stdout.write(JSON.stringify({ findings, lenses, path }));
