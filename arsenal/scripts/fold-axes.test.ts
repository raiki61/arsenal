// 軸を確かめて並べるスクリプト（fold-axes.ts）のテスト。
import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tally = { differs: [{ id: "d1" }, { id: "d2" }, { id: "d3" }], same: 1 };
const places = [{ file: "src/a.ts", quote: "q", state: "unmatched", lines: [], by_change: [], why: "not a file" }];
const axis = (name: string, verdict: string, differs: string[], why = `why ${name}`) => ({
  axis: name,
  change_side: "c",
  world_side: "w",
  verdict,
  why,
  differs,
  places,
  searched: [`words of ${name}`],
});
// まとめと軸は、それを書く tally-world.ts と check-places.ts が返すのと同じく、ファイルのパスで渡す。
const write = (value: object) => {
  const path = join(mkdtempSync(join(tmpdir(), "fold-axes-")), "value.json");
  writeFileSync(path, JSON.stringify(value));
  return path;
};
const plain = write(tally);
function run(axes: object[], stance?: string, causes: object[] = [], tallied = plain) {
  const env: Record<string, string> = { PATH: process.env.PATH ?? "", INPUTS_TALLIED: tallied, INPUTS_AXES: write({ axes }), INPUTS_CAUSES: JSON.stringify(causes) };
  if (stance !== undefined) env.INPUTS_STANCE = stance;
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "fold-axes.ts")], { env });
  return { code: child.exitCode, out: child.exitCode === 0 ? JSON.parse(child.stdout.toString()) : null, stderr: child.stderr.toString() };
}

test("欠けている軸を先頭に、省いてよい軸を畳んで返し、どちらにも在った場所と探した範囲を残し、まとめをそのまま添える", () => {
  const { out } = run([axis("a", "omittable", ["d1"]), axis("b", "lacking", ["d2", "d3"])], "s");
  expect(Object.keys(out)).toEqual(["stance", "causes", "lacking", "unjudged", "omittable", "misjudged", "unbundled", "tally"]);
  expect(out.lacking).toEqual([{ ...axis("b", "lacking", ["d2", "d3"]), removes: [] }]);
  expect(out.omittable).toEqual([{ axis: "a", why: "why a", differs: ["d1"], places, searched: ["words of a"] }]);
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

// 作り物の題材: 注文の履歴を 1 つの通知に詰めて送り（1）、上限を超えたら古い注文から切り（2）、切った数を記録する（3）。
const challengeOf = (id: string) => `Choose the way of ${id} unless the receiver cannot join the messages.`;
const differ = (id: string, n: number, verdict: string, arises_from: number) => ({
  id,
  n,
  mechanism: `mechanism ${n}`,
  verdict,
  arises_from,
  challenge: challengeOf(id),
});
const orders = write({
  differs: [
    differ("d1", 1, "differs", 0),
    differ("d2", 2, "not_arising", 1),
    differ("d3", 2, "not_arising", 1),
    differ("d4", 2, "differs", 1),
    differ("d5", 3, "differs", 2),
    { id: "d6", n: 0, mechanism: "", challenge: "c" },
  ],
});
const by = (...ids: string[]) => ids.map((id) => ({ id, challenge: challengeOf(id) }));

test("相手の側では問題が生まれない違いが欠けている軸に入ると、要らなくなる仕組みを、条件の文を字のまま、別の欠けている軸の同じ仕組みの違いと一緒に付ける", () => {
  const { out } = run([axis("a", "lacking", ["d1", "d2", "d3", "d6"]), axis("b", "lacking", ["d4", "d5"])], "s", [], orders);
  expect(out.lacking.map((a: { removes: object[] }) => a.removes)).toEqual([
    [{ n: 2, mechanism: "mechanism 2", because_of: 1, by: by("d2", "d3"), moot: ["d4"] }],
    [], // 元の仕組みがあっても、解き方だけが違う仕組みは入れない
  ]);
});

test("要らなくなる仕組みは、省いてよい軸と決めない軸には付けず、省いてよい軸の違いを moot に入れない", () => {
  const { out } = run([axis("a", "lacking", ["d1", "d2"]), axis("b", "omittable", ["d3", "d4", "d5", "d6"])], "s", [], orders);
  expect(out.lacking[0].removes).toEqual([{ n: 2, mechanism: "mechanism 2", because_of: 1, by: by("d2"), moot: [] }]);
  expect(Object.keys(out.omittable[0])).toEqual(["axis", "why", "differs", "places", "searched"]);
  const all = axis("a", "unjudged", ["d1", "d2", "d3", "d4", "d5", "d6"], "");
  expect(run([all], "", [], orders).out.unjudged).toEqual([all]);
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
