// 簡素化の直しの 1 回分の形（置き場の output-types.yaml の札 simplify-round）を読むスクリプトが共有する、型と、繰り返しを続けるかの決め方。
// スクリプトが読み込む、共有の物である。Archon が script: で呼ぶ物ではない（置き場は、方式設計書の「置き場と依存の向き」）。
export type Finding = { path: string; place: "core" | "edge"; weight: "substantive" | "trivial"; problem: string; applied: boolean };
export type Round = { status: "done" | "tool-not-called"; reason: string; findings: Finding[]; fixed: string[] };
// 繰り返しを続けるのは、その回に直した、中心の実のある指摘があるときだけ。直さないと決めた指摘では、次の回を回さない（同じ指摘を繰り返すだけになるため）。
export const fixedOnCore = (finding: Finding) => finding.place === "core" && finding.weight === "substantive" && finding.applied;
