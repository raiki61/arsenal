// 違いを束ねた軸（INPUTS_AXES のパスのファイル。places は照合済み）を、変更の方針（INPUTS_STANCE。空なら書かれた理由が無い）と、比べた結果のまとめ（INPUTS_TALLIED のパスのファイル）に当てて確かめ、欠けている軸を先頭に並べて返す。
// 変更が手を付けていない原因（INPUTS_CAUSES）は、軸に入ったかによらず、受け取ったまま返す（束ねる AI が落としても、読む人に届くようにする）。
// 省いてよい軸（omittable）に places と searched を残すのは、在る物が届いているから省く軸では、場所が決めの根拠になるため。
// removes: その軸の世の中の側を選ぶと要らなくなる、変更の仕組み。not_arising（相手の側では、その問題が生まれない）の違いだけから組む。because_of は、その仕組みを要るようにした元の仕組みの番号、by は根拠の違い、moot は、同じ仕組みについて別の欠けている軸にある違いの番号。
//   by の challenge は「…でない限り」の条件を持つので、字のまま写す（条件が当てはまれば、その仕組みは要るままである）。
//   欠けている軸にだけ付ける。省いてよい軸では世の中の側を選ばず、決めない軸の判定は、まとめの differs で読める。
// 合わない軸と、ちょうど 1 つの軸に入らなかった違いは、直して合わせずに、訳を付けて返す（misjudged、unbundled。AI の答えの欠けを、コードで吸わない）。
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
// 変更の方針は空でもよい値なので read を通さないが、渡されていないときは、空と読まずに失敗させる。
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
// process.exit を呼ばない（訳は run-file.ts の頭）
process.stdout.write(JSON.stringify(result));
