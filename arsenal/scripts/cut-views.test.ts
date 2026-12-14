// 分野のモデルと差を観点ごとに切り、違いの形にするスクリプト（cut-views.ts）のテスト。
import { expect, test } from "bun:test";
import { type Diff, differs, type Model, unused, views } from "./cut-views";

const model: Model = {
  rows: [
    { id: "r1", name: "above", outside: true },
    { id: "r2", name: "the field" },
  ],
  items: [
    { id: "m1", name: "release gate", condition: "when scores decide a release", excerpts: [{ url: "https://e.example.org/gate" }, { url: "https://e.example.org/gate" }] },
    { id: "m2", name: "hosted scorer", condition: "", excerpts: [{ url: "https://e.example.org/scorer" }] },
  ],
};
const lacking = (world: string, name: string, row: string, phase: string, column: string, reading: string) => ({ world, name, row, phase, column, reading });
const diff: Diff = {
  lacking: [
    lacking("m1", "release gate", "the field", "pre_release", "parts", "gap"),
    lacking("m3", "dashboards", "the field", "production", "product", "install_a_tool"),
    lacking("m4", "apps on top", "above", "any", "own", "shown"),
  ],
  placed: [{ ours: "o1", name: "our scorer", wheres: ["mechanism 2"], world: "m2", world_name: "hosted scorer", row: "the field", phase: "development" }],
  ours_only: [
    { name: "our queue", wheres: ["mechanism 1"], alternative: { world: "m9", name: "a broker" } },
    { name: "our log", wheres: ["mechanism 1"], alternative: null },
  ],
  maker: [
    { ours: "o1", world: "m2", reading: "builds_what_a_product_offers" },
    { ours: "o1", world: "m2", reading: "made_by_another" },
  ],
};
const lines = [
  { n: 1, where: "mechanism 1", text: "queues the messages" },
  { n: 2, where: "mechanism 2", text: "scores the answers" },
];

test("モデルと差を、地図の行と、項目の時期で切り、行ごとに、置かれた物と、読み方ごとの無い物を並べる", () => {
  const cut = views(model, diff);
  expect(cut.system).toEqual([
    { row: "above", outside: true, ours: [], gap: [], install: [], shown: 1 },
    { row: "the field", outside: false, ours: ["hosted scorer"], gap: ["release gate"], install: ["dashboards"], shown: 0 },
  ]);
  // 時期で切ると、こちらの物が 1 つも無い時期に、欠けの候補があるのが見える。
  expect(cut.phase.map(({ phase, ours, gap, install, shown }) => [phase, ours.length, gap, install, shown])).toEqual([
    ["development", 1, [], [], 0],
    ["pre_release", 0, ["release gate"], [], 0],
    ["production", 0, [], ["dashboards"], 0],
    ["improvement", 0, [], [], 0],
    ["any", 0, [], [], 1],
  ]);
  // 時期の無い差（前の版の差のファイル）は、どれでも（any）に入れる。
  const old = { ...diff, lacking: [{ world: "m1", name: "release gate", row: "the field", column: "parts", reading: "gap" }], placed: [] };
  expect(views(model, old).phase.at(-1)?.gap).toEqual(["release gate"]);
});

test("違いにするのは、欠けの候補と、作り過ぎの候補と、世界の別のやり方だけで、道具を入れれば済む物と見せるだけの物は違いにしない", () => {
  const out = differs("f1", model, diff, lines);
  expect(out.map((d) => [d.n, d.mechanism, d.against.name, d.practice, d.sources])).toEqual([
    [0, "", "release gate", "release gate (when scores decide a release)", ["https://e.example.org/gate"]],
    [2, "scores the answers", "hosted scorer", "hosted scorer", ["https://e.example.org/scorer"]],
    // 地図に無い世界の項目は、名前だけを書き方にする。
    [1, "queues the messages", "a broker", "a broker", []],
  ]);
  expect(out.map((d) => d.challenge)).toEqual([
    'In the world products give the pieces and leave putting them together to the user (row "the field", phase pre_release): release gate. The change has nothing for it.',
    "The change builds our scorer for itself where products offer it as a feature (hosted scorer).",
    "The change builds our queue, which the map of the field has no item for; the world does it as a broker.",
  ]);
  expect(out.every((d) => d.field === "f1" && d.level === "line" && d.layer === "architecture")).toBe(true);
  // 根拠は、照合に残った抜き書きがある物だけ web。相手の種類は、各社が自前で作る物は practice、誰が作るかを出どころが言わない物は standard。
  expect(out.map((d) => d.basis)).toEqual(["web", "web", "knowledge"]);
  expect(out.map((d) => d.against.kind)).toEqual(["product", "product", "product"]);
  const own = { ...model, items: model.items.map((i) => ({ ...i, column: "own" })) };
  expect(differs("f1", own, diff, lines)[0].against.kind).toBe("practice");
  const said = { ...model, items: model.items.map((i) => ({ ...i, column: "unplaced" })) };
  const only = differs("f1", said, { ...diff, lacking: diff.lacking.map((l) => ({ ...l, column: "unplaced" })) }, lines)[0];
  expect(only.against.kind).toBe("standard");
  expect(only.challenge).toStartWith("In the world only standards, research or criticism speak of it, and no source says who builds it (row ");
});

test("渡された地図のうち、どの分野とも文が違う物は、使われなかった訳を返す", () => {
  expect(unused(["f1", "f2"], ["f1", "f3"])).toEqual(['the given map of the field "f2" was not used: no field of this run has the same sentence']);
});
