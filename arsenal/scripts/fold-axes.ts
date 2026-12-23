// 違いを束ねた軸（INPUTS_AXES のパスのファイルの axes。リポジトリに在った場所〔places〕は、照合の状態が付いている）を、変更の方針（INPUTS_STANCE。空なら書かれた理由が無い）と比べた結果のまとめ（INPUTS_TALLIED のパスのファイル。differs に d1 からの番号と、比べた組なら判定〔verdict〕と元の仕組みの番号〔arises_from〕）に当てて確かめ、欠けている軸を先頭に並べて返す。
// 変更が手を付けていない原因（INPUTS_CAUSES。空の並びなら、見つからなかった）は、軸に入ったかによらず、受け取ったまま返す（束ねる AI が落としても、読む人に届くようにする）。
// 返す物: stance、causes、lacking（欠けている軸。並びは受け取った順で、軸ごとに removes を付ける）、unjudged（変更の方針が無くて決めなかった軸）、omittable（省いてよい軸。軸、訳、違いの番号と、在った場所、探した範囲に畳む。在る物が届いているから省いてよい軸では、場所が決めの根拠になるため）、
//   misjudged（変更の方針と決めが合わない軸、訳の無い軸、考えが無いのに訳のある軸、違いを 1 つも持たない軸。訳を付けて、どの並びにも入れずに返す）、unbundled（ちょうど 1 つの軸に入らなかった違いの番号と訳）、tally（受け取ったまとめを、そのまま）。
// removes: その軸の世の中の側を選ぶと要らなくなる、変更の仕組みの並び（無ければ空）。軸の違いのうち、相手の側では問題が生まれないと判定された物（not_arising）から、仕組みごとに組む。
//   n と mechanism（その仕組み）、because_of（その仕組みを要るようにした、元の仕組みの番号）、by（根拠の違いの番号と、選ばない訳の問い）、moot（同じ仕組みについて、別の欠けている軸にある違いの番号）。
//   選ばない訳の問いは、「…でない限り」の条件を持つので、字のまま写す（条件が当てはまれば、その仕組みは要るままである）。
//   省いてよい軸には付けない（世の中の側を選ばない軸なので）。決めない軸にも付けない（その判定は、まとめの differs で読める）。
// 決めを直して合わせることはしない（AI の答えの欠けを、コードで吸わない）。合わない物は、訳を付けて返す。
import type { Checked } from "./check-places";
import { readRunFile } from "./run-file";

type Differ = { id: string; n: number; mechanism: string; challenge: string; verdict?: string; arises_from?: number };
type Axis = { axis: string; change_side: string; world_side: string; verdict: "lacking" | "omittable" | "unjudged"; why: string; differs: string[]; places: Checked[]; searched: string[] };
const read = (name: string) => JSON.parse(process.env[name] || "null") ?? fail(`${name} is not set.`);
function fail(why: string): never {
  throw new Error(`fold-axes: ${why}`);
}
const causes: { cause: string; needed_at: string; held_at: string }[] = read("INPUTS_CAUSES");
const tally: { differs: Differ[] } = readRunFile(process.env.INPUTS_TALLIED || fail("INPUTS_TALLIED is not set."));
const { axes }: { axes: Axis[] } = readRunFile(process.env.INPUTS_AXES || fail("INPUTS_AXES is not set."));
// 変更の方針は空でもよい値なので read を通さないが、渡されていないときは、空と読まずに失敗させる。空白だけの字は空と読む。
const stance = (process.env.INPUTS_STANCE ?? fail("INPUTS_STANCE is not set.")).trim();
const misfit = ({ verdict, why, differs }: Axis) => {
  if (differs.length === 0) return "an axis with no difference";
  if (stance === "" && verdict !== "unjudged") return `verdict ${verdict} without a way of thinking (unjudged when none is written)`;
  if (stance !== "" && verdict === "unjudged") return "verdict unjudged although a way of thinking is written";
  if (verdict === "unjudged") return why.trim() === "" ? "" : "verdict unjudged with a reason";
  return why.trim() === "" ? `verdict ${verdict} without a reason` : "";
};
const judged = axes.map((a) => ({ a, problem: misfit(a) }));
const misjudged = judged.filter((j) => j.problem !== "").map(({ a, problem }) => ({ ...a, problem }));
const fit = (verdict: Axis["verdict"]) => judged.filter((j) => j.problem === "" && j.a.verdict === verdict).map((j) => j.a);
const lacking = fit("lacking");
const inLacking = new Set(lacking.flatMap((o) => o.differs));
const removes = (a: Axis) => {
  const gone = tally.differs.filter((d) => d.verdict === "not_arising" && a.differs.includes(d.id));
  return [...Map.groupBy(gone, (d) => d.n)].map(([n, group]) => {
    const { mechanism, arises_from } = group[0] as Differ;
    return {
      n,
      mechanism,
      because_of: arises_from,
      by: group.map(({ id, challenge }) => ({ id, challenge })),
      moot: tally.differs.filter((d) => d.n === n && inLacking.has(d.id) && !a.differs.includes(d.id)).map((d) => d.id),
    };
  });
};
const known = new Set(tally.differs.map((d) => d.id));
const named = axes.flatMap((a) => a.differs);
const times = (id: string) => named.filter((x) => x === id).length;
const unbundled = [
  ...[...known].filter((id) => times(id) !== 1).map((id) => ({ id, why: times(id) === 0 ? "in no axis" : `named ${times(id)} times` })),
  ...[...new Set(named)].filter((id) => !known.has(id)).map((id) => ({ id, why: "names no difference" })),
];
const omittable = fit("omittable").map(({ axis, why, differs, places, searched }) => ({ axis, why, differs, places, searched }));
const result = { stance, causes, lacking: lacking.map((a) => ({ ...a, removes: removes(a) })), unjudged: fit("unjudged"), omittable, misjudged, unbundled, tally };
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify(result));
