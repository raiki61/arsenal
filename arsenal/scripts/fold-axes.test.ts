// 軸を確かめて並べるスクリプト（fold-axes.ts）のテスト。
import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tally = { differs: [{ id: "d1" }, { id: "d2" }, { id: "d3" }], same: 1 };
const axis = (name: string, verdict: string, differs: string[], why = `why ${name}`) => ({ axis: name, change_side: "c", world_side: "w", verdict, why, differs });
// まとめは、それを書く tally-world.ts が返すのと同じく、ファイルのパスで渡す。
const tallied = join(mkdtempSync(join(tmpdir(), "fold-axes-")), "tally.json");
writeFileSync(tallied, JSON.stringify(tally));
function run(axes: object[], stance?: string, causes: object[] = []) {
  const env: Record<string, string> = { PATH: process.env.PATH ?? "", INPUTS_TALLIED: tallied, INPUTS_AXES: JSON.stringify({ axes }), INPUTS_CAUSES: JSON.stringify(causes) };
  if (stance !== undefined) env.INPUTS_STANCE = stance;
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "fold-axes.ts")], { env });
  return { code: child.exitCode, out: child.exitCode === 0 ? JSON.parse(child.stdout.toString()) : null, stderr: child.stderr.toString() };
}

test("欠けている軸を先頭に、省いてよい軸を訳と番号だけに畳んで返し、まとめをそのまま添える", () => {
  const { out } = run([axis("a", "omittable", ["d1"]), axis("b", "lacking", ["d2", "d3"])], "s");
  expect(Object.keys(out)).toEqual(["stance", "causes", "lacking", "unjudged", "omittable", "misjudged", "unbundled", "tally"]);
  expect(out.lacking).toEqual([axis("b", "lacking", ["d2", "d3"])]);
  expect(out.omittable).toEqual([{ axis: "a", why: "why a", differs: ["d1"] }]);
  expect([out.stance, out.unjudged, out.misjudged, out.unbundled]).toEqual(["s", [], [], []]);
  expect(out.tally).toEqual(tally);
});

test("変更の方針が無いのに決めた軸、変更の方針があるのに決めない軸、訳の無い軸は、直さずに訳を付けて misjudged に返す", () => {
  const none = run([axis("a", "lacking", ["d1", "d2"]), axis("b", "unjudged", ["d3"], "")], "  ").out;
  expect(none.stance).toBe("");
  expect(none.misjudged.map((a: { axis: string; problem: string }) => [a.axis, a.problem])).toEqual([["a", "verdict lacking without a way of thinking (unjudged when none is written)"]]);
  expect(none.unjudged.map((a: { axis: string }) => a.axis)).toEqual(["b"]);
  const given = run([axis("a", "unjudged", ["d1"]), axis("b", "omittable", ["d2", "d3"], " ")], "s").out;
  expect(given.misjudged.map((a: { axis: string; problem: string }) => [a.axis, a.problem])).toEqual([
    ["a", "verdict unjudged although a way of thinking is written"],
    ["b", "verdict omittable without a reason"],
  ]);
  const odd = run([axis("a", "unjudged", ["d1", "d2", "d3"], "a reason"), axis("b", "unjudged", [], "")], "").out;
  expect(odd.misjudged.map((a: { axis: string; problem: string }) => [a.axis, a.problem])).toEqual([
    ["a", "verdict unjudged with a reason"],
    ["b", "an axis with no difference"],
  ]);
  expect([given.lacking, given.omittable]).toEqual([[], []]);
});

test("どの軸にも無い違い、2 回名指された違い、無い違いを指す番号を、訳を付けて unbundled に返す", () => {
  const { out } = run([axis("a", "lacking", ["d1", "d9", "d3", "d3"]), axis("b", "lacking", ["d1"])], "s");
  expect(out.unbundled).toEqual([
    { id: "d1", why: "named 2 times" },
    { id: "d2", why: "in no axis" },
    { id: "d3", why: "named 2 times" },
    { id: "d9", why: "names no difference" },
  ]);
});

test("変更が手を付けていない原因は、どの軸も応えていなくても、そのまま返す", () => {
  const causes = [{ cause: "the sender never learns the size limit", needed_at: "sender.ts", held_at: "limits.ts" }];
  const { out } = run([axis("a", "omittable", ["d1", "d2", "d3"])], "s", causes);
  expect(out.causes).toEqual(causes);
  expect(run([axis("a", "unjudged", ["d1", "d2", "d3"], "")], "", causes).out.causes).toEqual(causes);
});

test("変更の方針が渡されていなければ、空と読まずに失敗する", () => {
  const r = run([]);
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("fold-axes: INPUTS_STANCE is not set.");
});
