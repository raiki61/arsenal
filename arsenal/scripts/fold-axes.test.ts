// 軸を確かめて並べるスクリプト（fold-axes.ts）のテスト。
import { expect, test } from "bun:test";
import { join } from "node:path";

const tally = { differs: [{ id: "d1" }, { id: "d2" }, { id: "d3" }], same: 1 };
const axis = (name: string, verdict: string, differs: string[], why = `why ${name}`) => ({ axis: name, change_side: "c", world_side: "w", verdict, why, differs });
function run(axes: object[], stance: string) {
  const env = { PATH: process.env.PATH ?? "", INPUTS_TALLIED: JSON.stringify(tally), INPUTS_AXES: JSON.stringify({ axes }), INPUTS_STANCE: stance };
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "fold-axes.ts")], { env });
  return { code: child.exitCode, out: child.exitCode === 0 ? JSON.parse(child.stdout.toString()) : null, stderr: child.stderr.toString() };
}

test("欠けている軸を先頭に、省いてよい軸を訳と番号だけに畳んで返し、まとめをそのまま添える", () => {
  const { out } = run([axis("a", "omittable", ["d1"]), axis("b", "lacking", ["d2", "d3"])], "s");
  expect(Object.keys(out)).toEqual(["stance", "lacking", "unjudged", "omittable", "misjudged", "unbundled", "tally"]);
  expect(out.lacking).toEqual([axis("b", "lacking", ["d2", "d3"])]);
  expect(out.omittable).toEqual([{ axis: "a", why: "why a", differs: ["d1"] }]);
  expect([out.stance, out.unjudged, out.misjudged, out.unbundled]).toEqual(["s", [], [], []]);
  expect(out.tally).toEqual(tally);
});

test("考え方が無いのに決めた軸、考え方があるのに決めない軸、訳の無い軸は、直さずに訳を付けて misjudged に返す", () => {
  const none = run([axis("a", "lacking", ["d1", "d2"]), axis("b", "unjudged", ["d3"], "")], "").out;
  expect(none.misjudged.map((a: { axis: string; problem: string }) => [a.axis, a.problem])).toEqual([["a", "verdict lacking without a way of thinking (unjudged when none is written)"]]);
  expect(none.unjudged.map((a: { axis: string }) => a.axis)).toEqual(["b"]);
  const given = run([axis("a", "unjudged", ["d1"]), axis("b", "omittable", ["d2", "d3"], " ")], "s").out;
  expect(given.misjudged.map((a: { axis: string; problem: string }) => [a.axis, a.problem])).toEqual([
    ["a", "verdict unjudged although a way of thinking is written"],
    ["b", "verdict omittable without a reason"],
  ]);
  expect([given.lacking, given.omittable]).toEqual([[], []]);
});

test("どの軸にも無い違い、2 つの軸にある違い、無い違いを指す番号を、訳を付けて unbundled に返す", () => {
  const { out } = run([axis("a", "lacking", ["d1", "d9"]), axis("b", "lacking", ["d1"])], "s");
  expect(out.unbundled).toEqual([
    { id: "d1", why: "in 2 axes" },
    { id: "d2", why: "in no axis" },
    { id: "d3", why: "in no axis" },
    { id: "d9", why: "names no difference" },
  ]);
});
