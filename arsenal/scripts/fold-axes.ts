// 違いを束ねた軸（INPUTS_AXES の axes）を、考え方（INPUTS_STANCE。空なら書かれた理由が無い）と比べた結果のまとめ（INPUTS_TALLIED。differs に d1 からの番号）に当てて確かめ、欠けている軸を先頭に並べて返す。
// 返す物: stance、lacking（欠けている軸。並びは受け取った順）、unjudged（考え方が無くて決めなかった軸）、omittable（省いてよい軸。軸、訳、違いの番号だけに畳む）、
//   misjudged（考え方と決めが合わない軸と、訳の無い軸。訳を付けて、どの並びにも入れずに返す）、unbundled（ちょうど 1 つの軸に入らなかった違いの番号と訳）、tally（受け取ったまとめを、そのまま）。
// 決めを直して合わせることはしない（AI の答えの欠けを、コードで吸わない）。合わない物は、訳を付けて返す。
type Axis = { axis: string; change_side: string; world_side: string; verdict: "lacking" | "omittable" | "unjudged"; why: string; differs: string[] };
const read = (name: string) => JSON.parse(process.env[name] || "null") ?? fail(`${name} is not set.`);
function fail(why: string): never {
  throw new Error(`fold-axes: ${why}`);
}
const tally: { differs: { id: string }[] } = read("INPUTS_TALLIED");
const axes: Axis[] = read("INPUTS_AXES").axes;
const stance = (process.env.INPUTS_STANCE ?? "").trim();
const misfit = ({ verdict, why }: Axis) => {
  if (stance === "" && verdict !== "unjudged") return `verdict ${verdict} without a way of thinking (unjudged when none is written)`;
  if (stance !== "" && verdict === "unjudged") return "verdict unjudged although a way of thinking is written";
  return verdict !== "unjudged" && why.trim() === "" ? `verdict ${verdict} without a reason` : "";
};
const misjudged = axes.filter((a) => misfit(a) !== "").map((a) => ({ ...a, problem: misfit(a) }));
const fit = (verdict: Axis["verdict"]) => axes.filter((a) => a.verdict === verdict && misfit(a) === "");
const known = new Set(tally.differs.map((d) => d.id));
const times = (id: string) => axes.filter((a) => a.differs.includes(id)).length;
const unbundled = [
  ...[...known].filter((id) => times(id) !== 1).map((id) => ({ id, why: times(id) === 0 ? "in no axis" : `in ${times(id)} axes` })),
  ...[...new Set(axes.flatMap((a) => a.differs))].filter((id) => !known.has(id)).map((id) => ({ id, why: "names no difference" })),
];
const omittable = fit("omittable").map(({ axis, why, differs }) => ({ axis, why, differs }));
const result = { stance, lacking: fit("lacking"), unjudged: fit("unjudged"), omittable, misjudged, unbundled, tally };
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify(result));

export {}; // モジュールにして、ほかのスクリプトと名前をぶつけない
