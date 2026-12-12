// 指摘の並び（with: の findings。INPUTS_FINDINGS。JSON の配列）のうち、パスの指定（INPUTS_PATHS。空なら指定が無い）も見て、その回に直した中心の実のある指摘（finding.ts の決め方）を数えて返す（count）。
// 1 件の形は、置き場の output-types.yaml の札 simplify-round の findings の 1 件。数えるのは AI ではなくここにする。AI が自分の指摘を数えると、指摘と数が食い違いうるため。
import { type Finding, fixedOnCore } from "./finding";

const findings = JSON.parse(process.env.INPUTS_FINDINGS || "null") as Finding[] | null;
if (!Array.isArray(findings)) throw new Error("count-core: findings must be a JSON array.");
const count = findings.filter(fixedOnCore(process.env.INPUTS_PATHS ?? "")).length;
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ count }));
