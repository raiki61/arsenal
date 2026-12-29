// 目ごとの指摘に、目の名前（lens）と番号（index）を付けて、1 つに並べる。指摘を読む AI は、この 2 つで指摘を指す。AI に配列の位置を数えさせると、無い番号を指した（検証 30）。
// 受け取る物: 目の名前の並びと、目ごとの出力（受け取り方は named-inputs.ts）。
// 返す物: 番号を付けた指摘の並び findings、目が何を見て、何を見ていないかを言う欄 lenses、番号から元の指摘を引く対応表 path（ファイルのパス）。
import { namedInputs } from "./named-inputs";
import { writeRunFile } from "./run-file";

type Output = { findings: object[] };
const outputs = namedInputs("number-findings", (value): value is Output => Array.isArray((value as Output | null)?.findings));
const findings = outputs.flatMap(([lens, output]) => output.findings.map((finding, index) => ({ ...finding, lens, index })));
const lenses = Object.fromEntries(outputs.map(([lens, { findings: _, ...rest }]) => [lens, rest]));
const path = writeRunFile("number-findings", "lenses.json", Object.fromEntries(outputs));
process.stdout.write(JSON.stringify({ findings, lenses, path }));
