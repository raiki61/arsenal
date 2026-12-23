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
    members: [{ n: 1, proposed: "a queue", level: "line", arises_from: 0 }],
    rows: [r("R1"), r("R2", false), r("R3")],
    missing: "",
    map: { field: "f1", map: "/m.json", placed: [], nearby: [] },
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
// 分野の地図から来た物（形は cut-views の頭のコメント）: 分野ごとの並びと、違いの形にした欠けの候補
const FIELD = { field: "f1", map: "/m.json", diff: "/d.json", views: { system: [], phase: [] } };
const GAP = {
  n: 0,
  mechanism: "",
  level: "line",
  class: "",
  field: "f1",
  against: { kind: "product", name: "w1", version: "" },
  layer: "architecture",
  challenge: "c",
  why: "w",
  practice: "p",
  basis: "web",
  sources: [],
};
const UNMAPPED = [{ field: "f2", why: "failed: stub" }];
// 組んだ結果と言い直しの結果はファイルで受け取り、結果の全部はファイルに書いて、path と differs を返す。out は、path のファイルの中身。
function run(items: object[], pairs: object[] = paired) {
  const dir = mkdtempSync(join(tmpdir(), "tally-world-"));
  writeFileSync(join(dir, "paired.json"), JSON.stringify({ classes: pairs, notes: ["b"] }));
  writeFileSync(join(dir, "restated.json"), JSON.stringify(restated));
  writeFileSync(join(dir, "views.json"), JSON.stringify({ fields: [FIELD], differs: [GAP], notes: ["unused map"] }));
  const env = {
    PATH: process.env.PATH ?? "",
    ARTIFACTS_DIR: dir,
    INPUTS_PAIRED: join(dir, "paired.json"),
    INPUTS_COMPARED: JSON.stringify({ items }),
    INPUTS_NAMES: JSON.stringify(names),
    INPUTS_RESTATED: join(dir, "restated.json"),
    INPUTS_MAPS: "/maps.json",
    INPUTS_UNMAPPED: JSON.stringify(UNMAPPED),
    INPUTS_VIEWS: join(dir, "views.json"),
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
      verdict: "differs",
      arises_from: 0,
      practice: "practice R1",
      basis: "web",
      sources: ["https://e.example.org/R1"],
    },
    // 分野の地図から来た違いは、比べた組の違いの後ろに、通しの番号で並ぶ
    { id: "d2", ...GAP },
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
  expect(out.notes).toEqual(["a", "b", "unused map"]);
  // 分野ごとの並びは、受け取った物をそのまま返し、地図の控えのパスを、次の実行に渡せるように返す。
  expect([out.fields, out.maps]).toEqual([[FIELD], "/maps.json"]);
  // 地図のできなかった分野は、訳と一緒に、受け取った物をそのまま返す。
  expect(out.unmapped).toEqual(UNMAPPED);
  expect([out.purpose, out.purpose_read]).toEqual(["p", false]);
});

test("答えの無い組、2 つある組、当てはまらない判定、短い選ばない訳の問いは、直さずに invalid に訳を付けて返し、合う組だけを数える", () => {
  const short = run([item("R1", "differs", "short"), item("R2", "none")]).out;
  expect(short.invalid.map((i: { row: string; why: string }) => [i.row, i.why])).toEqual([
    ["R1", "differs without a challenge of 20 characters"],
    ["R3", "no entry"],
  ]);
  expect([short.differs.map((d: { id: string }) => d.id), short.none]).toEqual([["d1"], 1]);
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

test("別の仕組みの手段から生まれる問題の行（origin）は、見つけた相手にも none を許し、ふつうの行は許さない", () => {
  const members = [
    { n: 1, proposed: "a queue", level: "line" },
    { n: 2, proposed: "tests for it", level: "origin" },
  ];
  const out = run([item("R1", "none"), { ...item("R1", "none"), n: 2 }], [{ id: "c1", members, rows: [r("R1")], missing: "", map: { field: "f1" } }]).out;
  expect(out.invalid).toEqual([{ class: "c1", row: "R1", n: 1, why: "verdict none does not fit (the line has means and the row found something)" }]);
  expect(out.none).toBe(1);
  expect(out.none_by).toEqual({ no_means: 0, not_found: 0, untouched: 1 });
});

test("相手の側では問題が生まれない組（not_arising）は、origin の行だけに許し、判定と元の仕組みの番号を付けて違いに入れ、選ばない訳の問いを求める", () => {
  const members = [
    { n: 1, proposed: "one big message", level: "line", arises_from: 0 },
    { n: 2, proposed: "cut the oldest", level: "origin", arises_from: 1 },
  ];
  const pairs = [{ id: "c1", members, rows: [r("R1"), r("R3")], missing: "" }];
  const challenge = "The request must cut because of the means of line 1; nR1 sends one by one. Choose that unless the receiver cannot join them.";
  const line = [item("R1", "not_arising", challenge), item("R3", "same")];
  const origin = (row: string, verdict: string, text: string) => ({ ...item(row, verdict, text), n: 2 });
  const { out } = run([...line, origin("R1", "not_arising", challenge), origin("R3", "differs", challenge)], pairs);
  expect(out.invalid).toEqual([{ class: "c1", row: "R1", n: 1, why: "verdict not_arising does not fit (only for a line compared in the class of the line its problem arises from)" }]);
  expect(out.differs.slice(0, 2)).toMatchObject([
    { id: "d1", n: 2, level: "origin", verdict: "not_arising", arises_from: 1, challenge },
    { id: "d2", n: 2, level: "origin", verdict: "differs", arises_from: 1 },
  ]);
  expect([out.differs.length, out.same, out.none]).toEqual([3, 1, 0]);
  const short = run([...line, origin("R1", "not_arising", "short"), origin("R3", "same", "")], pairs).out;
  expect(short.invalid.at(-1)).toEqual({ class: "c1", row: "R1", n: 2, why: "not_arising without a challenge of 20 characters" });
});

test("別の仕事を受け持つ相手の組（elsewhere）は、違うにも同じにも数えずに訳と一緒に返し、何も見つけていない行には許さない", () => {
  const out = run([item("R1", "elsewhere"), item("R2", "elsewhere"), item("R3", "differs", "The request does X; nR3 does Y. Choose Y unless Z.")]).out;
  expect(out.elsewhere).toEqual([{ n: 1, mechanism: "mechanism text 1", level: "line", class: "c1", against: { kind: "product", name: "nR1", version: "" }, layer: "architecture", why: "w" }]);
  expect(out.differs.map((d: { id: string }) => d.id)).toEqual(["d1", "d2"]);
  expect(out.invalid).toEqual([{ class: "c1", row: "R2", n: 1, why: "verdict elsewhere does not fit (none when the line has no means or the row found nothing)" }]);
  expect([out.same, out.none]).toEqual([0, 0]);
  const blank = run([{ ...item("R1", "elsewhere"), why: " " }, item("R2", "none"), item("R3", "same")]).out;
  expect(blank.invalid).toEqual([{ class: "c1", row: "R1", n: 1, why: "elsewhere without the job each side takes on" }]);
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
