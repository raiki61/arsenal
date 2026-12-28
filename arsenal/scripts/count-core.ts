// 指摘の並び（INPUTS_FINDINGS。JSON の字）のうち、その回に直した中心の実のある指摘（決め方は finding.ts。パスの指定は INPUTS_PATHS）を数えて返す。
// AI に数えさせないのは、指摘と数が食い違いうるため。
import { type Finding, fixedOnCore } from "./finding";

const findings = JSON.parse(process.env.INPUTS_FINDINGS || "null") as Finding[] | null;
if (!Array.isArray(findings)) throw new Error("count-core: findings must be a JSON array.");
const count = findings.filter(fixedOnCore(process.env.INPUTS_PATHS ?? "")).length;
// process.exit を呼ばない（訳は run-file.ts の頭）
process.stdout.write(JSON.stringify({ count }));
