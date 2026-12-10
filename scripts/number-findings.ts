// 目ごとの指摘に、目の名前と番号を付けて 1 つの並びにする。受け取るのは、目ごとの出力（INPUTS_LENSES。目の名前から、その出力への JSON の対応表）。
// 返すのは { findings: [{ lens, index, ...指摘 }] } で、index は、その目の findings の何番目か。束ねる AI に配列の位置を数えさせないため（数え違えて、無い番号を指した事実がある。検証 27）。
const lenses: Record<string, { findings?: object[] }> = JSON.parse(process.env.INPUTS_LENSES || "null") ?? {};
if (Object.keys(lenses).length === 0) throw new Error("number-findings: INPUTS_LENSES is not set or empty.");
const findings = Object.entries(lenses).flatMap(([lens, out]) => (out.findings ?? []).map((finding, index) => ({ lens, index, ...finding })));
process.stdout.write(JSON.stringify({ findings }));

export {}; // 読み込みの無いファイルは、型検査で全体の名前の場になり、ほかのスクリプトの名前とぶつかるため、モジュールにする
