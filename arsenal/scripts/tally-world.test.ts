// 比べた結果をまとめるスクリプト（tally-world.ts）のテスト。組ごとの確かめ（同じファイルの verdicts）も、ここから確かめる。
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const r = (id: string, found = true) => ({
  id,
  kind: "product",
  name: `n${id}`,
  version: "",
  layer: "architecture",
  practice: `practice ${id}`,
  found,
  basis: "web",
  sources: [{ url: `https://e.example.org/${id}` }],
});
const paired = [
  {
    id: "c1",
    problem: "p1",
    members: [{ n: 1, proposed: "a queue", level: "line" }],
    rows: [r("R1"), r("R2", false), r("R3")],
    missing: "",
    map: {
      field: "f1",
      map: "/m.json",
      placed: [],
      alone: [
        { n: 1, name: "our queue", row: "r", alternative: { world: "m1", name: "w1", kind: "product", practice: "p1", sources: ["https://e.example.org/m1"] } },
        { n: 1, name: "our log", row: "r", alternative: null },
      ],
      nearby: [
        { world: "m2", name: "w2", kind: "standard", practice: "p2", sources: [], row: "r", column: "unplaced", reading: "gap" },
        { world: "m1", name: "w1", kind: "product", practice: "p1", sources: ["https://e.example.org/m1"], row: "r", column: "product", reading: "install_a_tool" },
      ],
    },
  },
  { id: "c2", problem: "p2", members: [{ n: 2, proposed: "x", level: "line" }], rows: [], missing: "the searcher returned nothing for this class", map: { field: "f1", failed: "boom" } },
];
const item = (row: string, verdict: string, challenge = "") => ({ class: "c1", row, n: 1, verdict, challenge, why: "w" });
const names = { lines: [1, 2].map((n) => ({ n, text: `mechanism text ${n}` })), purpose: "p" };
const restated = {
  missing: [{ n: 3, why: "restate gave up after round 3" }],
  accepted: [
    { n: 1, unchecked: [] },
    { n: 2, unchecked: ["soft"] },
  ],
};
const checked = { status: { "c1/x1": { state: "kept", why: "" }, "c1/x2": { state: "dropped", why: "the fetch answered 404" }, "c1/x3": { state: "unchecked", why: "over the cap of 6 excerpts" } } };
// 地図から来る違い: 世界の別のやり方がある alone と、隣の無い物を、比べの違いの後ろに、同じ分野の同じ世界の項目は 1 つにして並べる。代わりの無い alone は足さない。
const mappedDiffers = (from: number) =>
  [
    ["m1", "w1", "product", "p1", ["https://e.example.org/m1"], "The change builds our queue where the field map has no item; the world does it as w1."],
    ["m2", "w2", "standard", "p2", [], 'The field map puts w2 (unplaced) in the row "r" beside what the change builds, and the change has nothing for it.'],
  ].map(([, name, kind, practice, sources, challenge], i) => ({
    id: `d${from + i}`,
    n: 1,
    mechanism: "mechanism text 1",
    level: "line",
    class: "c1",
    against: { kind, name, version: "" },
    layer: "architecture",
    challenge,
    why: 'The map of the field "f1" places this world item next to the change\'s mechanisms.',
    practice,
    basis: "web",
    sources,
  }));
// 組んだ結果と言い直しの結果はファイルで受け取り、結果の全部はファイルに書いて、path と differs を返す。out は、path のファイルの中身。
function run(items: object[], pairs: object[] = paired) {
  const dir = mkdtempSync(join(tmpdir(), "tally-world-"));
  writeFileSync(join(dir, "paired.json"), JSON.stringify({ classes: pairs, notes: ["b"] }));
  writeFileSync(join(dir, "restated.json"), JSON.stringify(restated));
  writeFileSync(join(dir, "diff.json"), JSON.stringify({ path: join(dir, "diff.json"), unstated: [{ assumption: "a", why: "w" }], lacking: [] }));
  writeFileSync(join(dir, "maps.json"), JSON.stringify({ maps: [{ field: "f1", map: "/m.json", diff: join(dir, "diff.json") }] }));
  const env = {
    PATH: process.env.PATH ?? "",
    ARTIFACTS_DIR: dir,
    INPUTS_PAIRED: join(dir, "paired.json"),
    INPUTS_COMPARED: JSON.stringify({ items }),
    INPUTS_NAMES: JSON.stringify(names),
    INPUTS_RESTATED: join(dir, "restated.json"),
    INPUTS_MAPS: join(dir, "maps.json"),
    INPUTS_CHECKED: JSON.stringify(checked),
    INPUTS_DEPS: JSON.stringify({ deps: [], notes: ["a"] }),
  };
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "tally-world.ts")], { env });
  if (child.exitCode !== 0) return { code: child.exitCode, out: null, stderr: child.stderr.toString() };
  const stdout = JSON.parse(child.stdout.toString());
  expect(Object.keys(stdout)).toEqual(["path", "differs"]); // 育つ結果の全部を、出力に戻さない
  const { path, differs } = stdout;
  const out = JSON.parse(readFileSync(path, "utf8"));
  expect(differs).toEqual(out.differs);
  return { code: 0, out, stderr: child.stderr.toString() };
}

test("違う組を、仕組み、相手、世の中の解き方、選ばない訳の問い、出どころと一緒に返し、同じと比べる物が無いを数え、返らなかった物を黙って落とさない", () => {
  const { out } = run([item("R1", "differs", "The request does X; nR1 does Y. Choose Y unless Z."), item("R2", "none"), item("R3", "same")]);
  expect(out.differs).toEqual([
    {
      id: "d1",
      n: 1,
      mechanism: "mechanism text 1",
      level: "line",
      class: "c1",
      against: { kind: "product", name: "nR1", version: "" },
      layer: "architecture",
      challenge: "The request does X; nR1 does Y. Choose Y unless Z.",
      why: "w",
      practice: "practice R1",
      basis: "web",
      sources: ["https://e.example.org/R1"],
    },
    ...mappedDiffers(2),
  ]);
  expect(out.elsewhere).toEqual([]);
  expect([out.same, out.none]).toEqual([1, 1]);
  expect(out.none_by).toEqual({ no_means: 0, not_found: 1, untouched: 0 });
  expect(out.missing).toEqual([
    { n: 3, why: "restate gave up after round 3" },
    { n: 2, why: "class c2: the searcher returned nothing for this class" },
  ]);
  expect(out.unchecked).toEqual([{ n: 2, problems: ["soft"] }]);
  expect(out.excerpts).toEqual({
    kept: 1,
    dropped: 1,
    unchecked: 1,
    reasons: [
      { excerpt: "c1/x2", state: "dropped", why: "the fetch answered 404" },
      { excerpt: "c1/x3", state: "unchecked", why: "over the cap of 6 excerpts" },
    ],
  });
  expect(out.notes).toEqual(["a", "b", 'c2: no map for the field "f1": boom']);
  // 分野ごとに、地図と差のファイルのパスだけを返す。地図を作れなかった種類は、notes に訳を足す。
  expect(out.fields).toEqual([{ field: "f1", map: "/m.json", diff: out.fields[0].diff }]);
  expect(out.fields[0].diff).toEndWith("diff.json");
  expect(out.where).toBeUndefined();
  expect([out.purpose, out.purpose_read]).toEqual(["p", false]);
});

test("答えの無い組、2 つある組、当てはまらない判定、短い選ばない訳の問いは、直さずに invalid に訳を付けて返し、合う組だけを数える", () => {
  const short = run([item("R1", "differs", "short"), item("R2", "none")]).out;
  expect(short.invalid.map((i: { row: string; why: string }) => [i.row, i.why])).toEqual([
    ["R1", "differs without a challenge of 20 characters"],
    ["R3", "no entry"],
  ]);
  expect([short.differs.map((d: { against: { name: string } }) => d.against.name), short.none]).toEqual([["w1", "w2"], 1]);
  const twice = run([item("R1", "same"), item("R2", "same"), item("R3", "same"), item("R3", "same")]).out;
  expect(twice.invalid.map((i: { row: string; why: string }) => [i.row, i.why])).toEqual([
    ["R2", "verdict same does not fit (none when the line has no means or the row found nothing)"],
    ["R3", "more than one entry"],
  ]);
  expect(twice.same).toBe(1);
  expect(twice.same_by).toEqual({ web: 1, knowledge: 0 });
  const stray = run([item("R1", "same"), item("R2", "none"), item("R3", "same"), { ...item("R9", "same") }]).out;
  expect(stray.invalid).toEqual([{ class: "c1", row: "R9", n: 1, why: "answers no pair" }]);
});

test("別の行の手段から生まれる問題の行（origin）は、見つけた相手にも none を許し、ふつうの行は許さない", () => {
  const members = [
    { n: 1, proposed: "a queue", level: "line" },
    { n: 2, proposed: "tests for it", level: "origin" },
  ];
  const out = run(
    [item("R1", "none"), { ...item("R1", "none"), n: 2 }],
    [{ id: "c1", members, rows: [r("R1")], missing: "", map: { field: "f1", map: "/m.json", placed: [], alone: [], nearby: [] } }],
  ).out;
  expect(out.invalid).toEqual([{ class: "c1", row: "R1", n: 1, why: "verdict none does not fit (the line has means and the row found something)" }]);
  expect(out.none).toBe(1);
  expect(out.none_by).toEqual({ no_means: 0, not_found: 0, untouched: 1 });
});

test("別の部品の仕事を受け持つ相手の組（elsewhere）は、違うにも同じにも数えずに訳と一緒に返し、何も見つけていない行には許さない", () => {
  const out = run([item("R1", "elsewhere"), item("R2", "elsewhere"), item("R3", "differs", "The request does X; nR3 does Y. Choose Y unless Z.")]).out;
  expect(out.elsewhere).toEqual([{ n: 1, mechanism: "mechanism text 1", level: "line", class: "c1", against: { kind: "product", name: "nR1", version: "" }, layer: "architecture", why: "w" }]);
  expect(out.differs.map((d: { id: string }) => d.id)).toEqual(["d1", "d2", "d3"]);
  expect(out.invalid).toEqual([{ class: "c1", row: "R2", n: 1, why: "verdict elsewhere does not fit (none when the line has no means or the row found nothing)" }]);
  expect([out.same, out.none]).toEqual([0, 0]);
  const blank = run([{ ...item("R1", "elsewhere"), why: " " }, item("R2", "none"), item("R3", "same")]).out;
  expect(blank.invalid).toEqual([{ class: "c1", row: "R1", n: 1, why: "elsewhere without the part the row takes on" }]);
  expect(blank.elsewhere).toEqual([]);
});

test("比べた組が 1 つも無ければ、組ごとの訳を付けて失敗する", () => {
  const r2 = run([]);
  expect(r2.code).not.toBe(0);
  expect(r2.stderr).toContain("tally-world: no pair of a request line and a counterpart was compared: c1/R1/line 1: no entry");
});

// 環境変数 1 つに入れると起動できない大きさ（検証 36）の組んだ結果も、ファイルで受け取るので動く（issue #156）。
test("環境変数 1 つに入らない大きさの組んだ結果も、ファイルで受け取って動く", () => {
  const big = [{ ...paired[0], rows: [r("R1"), r("R2", false), { ...r("R3"), practice: "x".repeat(200 * 1024) }] }];
  const { code, out, stderr } = run([item("R1", "same"), item("R2", "none"), item("R3", "same")], big);
  expect(stderr).toBe("");
  expect(code).toBe(0);
  expect(out.same).toBe(2);
});
