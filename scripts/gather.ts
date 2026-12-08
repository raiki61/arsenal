// 目ごとの出力を、1 つの結果にまとめる。review-change の最後のノードで、ワークフローの結果になる。
// 目の出力は、with: の eye_<名前> で受け取る（INPUTS_EYE_<名前>）。指摘には、出した目の名前（eye）を足して 1 つの並びにする。
// 目ごとの状態（status）も並べる。状態を返さない目（step-review。道具を呼ばない）は、done とする。
type Finding = Record<string, unknown>;
type Eye = { status?: string; reason?: string; scope?: string; findings: Finding[] };

const eyes = Object.entries(process.env)
  .filter(([key]) => key.startsWith("INPUTS_EYE_"))
  .map(([key, text]) => ({ eye: key.slice("INPUTS_EYE_".length).toLowerCase().replaceAll("_", "-"), out: JSON.parse(text ?? "") as Eye }))
  .sort((a, b) => a.eye.localeCompare(b.eye));
if (eyes.length === 0) throw new Error("gather: no eye output was passed (with: eye_<name>).");
const result = {
  findings: eyes.flatMap(({ eye, out }) => out.findings.map((finding) => ({ eye, ...finding }))),
  eyes: eyes.map(({ eye, out }) => ({ eye, status: out.status ?? "done", reason: out.reason ?? "", scope: out.scope ?? "" })),
};
// process.exit を呼ばない（tree-state.ts と同じ）。
process.stdout.write(JSON.stringify(result));
