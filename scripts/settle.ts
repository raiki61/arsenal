// 回の終わりに、繰り返しを止めるかを決める。受け取るのは、この回と前の回の、簡素化の直しの出力（with: の current と previous。INPUTS_CURRENT と INPUTS_PREVIOUS。前の回が無いときは空）。
// 出力の 1 件の形は、根の output-types.yaml の札 simplify-round。指摘ごとに、重さ（weight）と、当たった場所（place）を持つ。
// 止める訳は 2 つ。trivial: この回の指摘が、ささいな物だけ（0 件を含む）。edge: 前の回には中心の実のある指摘があり、この回の実のある指摘が、どれも端に移った。
// 返すのは { stop, why }（止めないときの why は空）。道具を呼べなかった回は、指摘が 0 件に見え、収まったと読み違えるので、失敗させる。
export {}; // 読み込みの無いファイルは、型と変数の名前がほかのスクリプトと同じ所に置かれる（TypeScript の決まり）ので、ファイルごとに分ける

type Finding = { path: string; place: string; weight: string };
type Round = { status: string; reason: string; findings: Finding[] };

const read = (name: string): Round | undefined => {
  const raw = process.env[name] ?? "";
  return raw === "" ? undefined : (JSON.parse(raw) as Round);
};
const current = read("INPUTS_CURRENT");
if (current === undefined) throw new Error("settle: no output of this round.");
if (current.status !== "done") throw new Error(`settle: the simplify skill could not be called in this round (${current.reason}).`);
const heavy = (round: Round | undefined) => (round?.findings ?? []).filter((finding) => finding.weight === "substantive");
const now = heavy(current);
const before = heavy(read("INPUTS_PREVIOUS"));
const why = now.length === 0 ? "trivial" : before.some((f) => f.place === "core") && now.every((f) => f.place === "edge") ? "edge" : "";
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ stop: why !== "", why }));
