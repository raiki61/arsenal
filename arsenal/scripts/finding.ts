// 簡素化の直しの 1 回分の形（置き場の output-types.yaml の札 simplify-round）を読むスクリプトが共有する、型と、繰り返しを続けるかの決め方。Archon が script: で呼ぶ物ではない（置き場は、方式設計書の「置き場と依存の向き」）。
import { withoutDotSlash } from "./run-file";

export type Finding = { path: string; place: "core" | "edge"; weight: "substantive" | "trivial"; problem: string; applied: boolean };
export type Round = { status: "done" | "tool-not-called"; reason: string; findings: Finding[]; fixed: string[] };
// パスの指定（paths。空白で区切った、リポジトリの根からのパス）があれば、その下のファイルへの指摘は、AI の申告した場所によらず中心に数える。
//   指定したのは直したい物そのものなので、文書でも中心である。AI の申告は文書を端に数え、文書を指定した実行が 1 回で止まった（検証 38）。部品のほうを変えないのは、部品は指定しない実行にも効くため。
export const onCore = (paths: string) => {
  const given = paths
    .split(/\s+/)
    .filter(Boolean)
    .map((path) => withoutDotSlash(path).replace(/\/+$/, ""));
  return (finding: Finding) => finding.place === "core" || given.some((path) => path === "." || path === "" || finding.path === path || finding.path.startsWith(`${path}/`));
};
// 直さないと決めた指摘では、次の回を回さない（同じ指摘を繰り返すだけになるため）。
export const fixedOnCore = (paths: string) => {
  const core = onCore(paths);
  return (finding: Finding) => core(finding) && finding.weight === "substantive" && finding.applied;
};
