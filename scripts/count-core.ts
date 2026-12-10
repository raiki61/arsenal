// 指摘の並び（with: の findings。INPUTS_FINDINGS。JSON の配列）のうち、場所が core で重さが substantive の物を数えて返す（count）。
// 1 件の形は、根の output-types.yaml の札 simplify-round の findings の 1 件。数えるのは AI ではなくここにする。AI が自分の指摘を数えると、指摘と数が食い違いうるため。
export {}; // 読み込みの無いファイルは、型と変数の名前がほかのスクリプトと同じ所に置かれる（TypeScript の決まり）ので、ファイルごとに分ける

type Finding = { place: string; weight: string };

const findings = JSON.parse(process.env.INPUTS_FINDINGS || "null") as Finding[] | null;
if (!Array.isArray(findings)) throw new Error("count-core: findings must be a JSON array.");
const count = findings.filter((f) => f.place === "core" && f.weight === "substantive").length;
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ count }));
