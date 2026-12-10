// 目ごとの指摘に目の名前と番号を付ける。束ねる AI に配列の位置を数えさせると、無い番号を指した（検証 28）。
const lenses: Record<string, { findings?: object[] }> = JSON.parse(process.env.INPUTS_LENSES || "null") ?? {};
if (Object.keys(lenses).length === 0) throw new Error("number-findings: INPUTS_LENSES is not set or empty.");
const findings = Object.entries(lenses).flatMap(([lens, out]) => (out.findings ?? []).map((finding, index) => ({ lens, index, ...finding })));
process.stdout.write(JSON.stringify({ findings }));

export {}; // モジュールにして、ほかのスクリプトと名前をぶつけない
