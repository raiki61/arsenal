// 目ごとの指摘に、目の名前（lens）と、その目の findings の中の位置（index。0 から）を付けて並べる。束ねる AI に配列の位置を数えさせると、無い番号を指した（検証 28）。
const lenses: Record<string, { findings?: object[] }> = JSON.parse(process.env.INPUTS_LENSES || "null") ?? {};
if (Object.keys(lenses).length === 0) throw new Error("number-findings: INPUTS_LENSES is not set or empty.");
const findings = Object.entries(lenses).flatMap(([lens, out]) => (out.findings ?? []).map((finding, index) => ({ ...finding, lens, index })));
process.stdout.write(JSON.stringify({ findings }));

export {}; // モジュールにして、ほかのスクリプトと名前をぶつけない
