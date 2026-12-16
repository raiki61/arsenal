// 流れの図の、組む関数（build）と、位置の控えから組む関数（load）と、全部の図の控えを比べる関数（staleFigures）と書く関数（writeFigures）のテスト。一時のリポジトリに小さなワークフローを置いて組み、箱と線の数と対応、呼んだワークフローの枠、止まる所、書くファイルと消すファイルを見る。
// 控えのファイル（docs/flows/<名前>.json）は、書いた物から load が同じ図を組むことと、止まる所と、check が違う控えを見つけることを見る。
// 位置の値（配置の道具が決める物）と、描いた字は、ここでは見ない。描いた字は、見る人が手元で作って目で見る。
import { afterAll, afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { build, type Figure, FLOWS, type Placed, staleFigures, toPlaced, writeFigures } from "./figure";
import { load } from "./load";

let repo: string;

const STEP = `name: step-a
nodes:
  - id: assemble
    script: assemble
    runtime: bun
    with:
      system: [adapters/a]
      prompt: [core/b]
      input: ""
  - id: run
    depends_on: [assemble]
    context: fresh
    model: "@m"
    systemPrompt: $assemble.output.system
    prompt: |
      $assemble.output.prompt
      $INPUTS.input
`;
// 呼ばれるワークフロー。returns の段から、親の次の段へ線が出る。
const INNER = `name: inner
returns: second
nodes:
  - id: first
    include: step-a
  - id: second
    include: step-a
    depends_on: [first]
`;
// 呼ぶワークフロー。入口の段が 2 つ（collect と side）あり、call が inner を呼び、last が call と side を待つ。
const OUTER = `name: outer
inputs: { goal: {} }
returns: last
nodes:
  - id: collect
    script: collect
  - id: side
    include: step-a
    with: { input: $INPUTS.goal }
  - id: call
    workflow: inner
    depends_on: [collect]
  - id: last
    include: step-a
    depends_on: [call, side]
`;

const put = (file: string, body: string) => {
  mkdirSync(dirname(join(repo, file)), { recursive: true });
  writeFileSync(join(repo, file), body);
};

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "figure-"));
  put("arsenal/aliases.yaml", 'aliases:\n  "@m": { provider: claude, model: opus, effort: high }\n');
  put("arsenal/prompts/adapters/a.md", "# 役 A\n");
  put("arsenal/prompts/core/b.md", "知識 B\n");
  put("arsenal/components/step-a.yaml", STEP);
  put("arsenal/weapons/inner.yaml", INNER);
  put("arsenal/weapons/outer.yaml", OUTER);
});
afterEach(() => rmSync(repo, { recursive: true }));
afterAll(() => {
  globalThis.onmessage = null; // elkjs が置く受け口を外す（figure.ts の終わりと同じ訳）
});

const ids = (figure: Figure) => ({ frames: figure.frames.map((f) => f.id), boxes: figure.boxes.map((b) => b.id) });
const links = (figure: Figure) => figure.edges.map((e) => `${e.from} → ${e.to}`).sort();

test("段を箱に、depends_on を線にし、呼んだワークフローの段は枠の id を頭に付けて、枠の中に置く", async () => {
  const figure = await build(repo, "outer");
  expect(figure.workflow).toBe("outer");
  expect(ids(figure)).toEqual({ frames: ["call"], boxes: ["collect", "side", "call/first", "call/second", "last", "(start)", "(returns)"] });
  expect(figure.frames[0]).toMatchObject({ kind: "workflow", workflow: "inner" });
  // 呼んだワークフローへの線は枠に入り、親へ返す線は、呼んだワークフローの returns の段から出る。入口の札から、前を待たない段へ線を引く。
  expect(links(figure)).toEqual(["(start) → collect", "(start) → side", "call/first → call/second", "call/second → last", "collect → call", "last → (returns)", "side → last"]);
});

test("fan_out の付いた呼び出しは、枠に、何ごとに動くかを持つ。fan_out をほかの段に書けば止める", async () => {
  put("arsenal/weapons/outer.yaml", OUTER.replace("    workflow: inner\n", "    workflow: inner\n    fan_out: { items: $collect.output, as: item }\n"));
  expect((await build(repo, "outer")).frames[0]).toMatchObject({ kind: "workflow", workflow: "inner", each: "$collect.output" });
  put("arsenal/weapons/outer.yaml", OUTER.replace("    script: collect\n", "    script: collect\n    fan_out: { items: x }\n"));
  await expect(build(repo, "outer")).rejects.toThrow("fan_out は、呼んだワークフローの段のほかは図にしていない");
});

test("呼んだワークフローの中の箱は、呼んだ先の記録に出る名前に枠の id を頭に付けた名前と、枠を持つ", async () => {
  const work = (await build(repo, "outer")).boxes.find((b) => b.id === "call/second")?.work;
  expect(work).toMatchObject({ exit: "call.second__run", loop: "call" });
  expect(work?.nodes.map((n) => n.name)).toEqual(["call.second__assemble", "call.second__run"]);
});

test("箱は枠の中に、線の端は箱の縁に収まる", async () => {
  const figure = await build(repo, "outer");
  const frame = figure.frames[0];
  if (frame === undefined) throw new Error("枠が無い");
  for (const box of figure.boxes.filter((b) => b.id.startsWith("call/"))) {
    expect(box.x).toBeGreaterThanOrEqual(frame.x);
    expect(box.y).toBeGreaterThanOrEqual(frame.y);
    expect(box.x + box.card.w).toBeLessThanOrEqual(frame.x + frame.w);
    expect(box.y + box.h).toBeLessThanOrEqual(frame.y + frame.h);
  }
  // 線の端は、箱の縁から内か外へ 2px 以内にある
  const ends = (boxes: { id: string; x: number; y: number; w: number; h: number }[], edges: Figure["edges"]) => {
    const area = new Map(boxes.map((b) => [b.id, b]));
    const near = (id: string, p: { x: number; y: number }) => {
      const b = area.get(id);
      if (b === undefined) throw new Error(`${id} が無い`);
      const out = Math.max(b.x - p.x, p.x - b.x - b.w, b.y - p.y, p.y - b.y - b.h); // 箱の外への距離（内なら負）
      const edge = Math.min(p.x - b.x, b.x + b.w - p.x, p.y - b.y, b.y + b.h - p.y); // 箱の中なら、いちばん近い縁までの距離
      return out <= 2 && (out > 0 || edge <= 2);
    };
    for (const edge of edges) {
      expect([edge.from, near(edge.from, edge.points[0] ?? { x: -1e9, y: 0 })]).toEqual([edge.from, true]);
      expect([edge.to, near(edge.to, edge.points.at(-1) ?? { x: -1e9, y: 0 })]).toEqual([edge.to, true]);
    }
  };
  ends([...toPlaced(figure).boxes, ...figure.frames], figure.edges);
});

test("ステップのカードだけが、押すと開く文を持つ", async () => {
  const figure = await build(repo, "outer");
  expect(figure.boxes.filter((b) => b.card.dialog !== undefined).map((b) => b.id)).toEqual(["side", "call/first", "call/second", "last"]);
});

test("図にしていないキーが来たら、黙って落とさずに止める", async () => {
  put("arsenal/weapons/outer.yaml", OUTER.replace("    script: collect\n", "    script: collect\n    retry: { max_attempts: 2 }\n"));
  await expect(build(repo, "outer")).rejects.toThrow("outer の collect: 図にしていないキー（retry）");
  put("arsenal/components/step-a.yaml", STEP.replace("    context: fresh\n", "    context: fresh\n    hooks: {}\n"));
  await expect(build(repo, "inner")).rejects.toThrow("step-a の run: 図にしていないキー（hooks）");
});

test("動くかを決めるキー（when: と trigger_rule:）は、ステップとスクリプトのカードに YAML の値のまま出し、枠の段では止める", async () => {
  put(
    "arsenal/weapons/outer.yaml",
    OUTER.replace("    script: collect\n", "    script: collect\n    trigger_rule: all_done\n").replace(
      "    with: { input: $INPUTS.goal }\n",
      "    with: { input: $INPUTS.goal }\n    when: \"$collect.output.go == 'true'\"\n",
    ),
  );
  const figure = await build(repo, "outer");
  const gate = (id: string) => {
    const face = figure.boxes.find((b) => b.id === id)?.card.face;
    return face !== undefined && "gate" in face ? face.gate : undefined;
  };
  expect(gate("collect")).toEqual(["trigger_rule: all_done"]);
  expect(gate("side")).toEqual(["when: $collect.output.go == 'true'"]);
  expect(gate("last")).toEqual([]);
  put("arsenal/weapons/outer.yaml", OUTER.replace("    workflow: inner\n", "    workflow: inner\n    when: \"$collect.output.go == 'true'\"\n"));
  const called = await build(repo, "outer");
  expect(called.frames.find((f) => f.id === "call")).toMatchObject({ kind: "workflow", gate: ["when: $collect.output.go == 'true'"] });
  put(
    "arsenal/weapons/looped.yaml",
    "name: looped\nnodes:\n  - id: rounds\n    when: \"$x.output == 'y'\"\n    loop_group:\n      max_iterations: 2\n      nodes:\n        - id: a\n          include: step-a\n",
  );
  await expect(build(repo, "looped")).rejects.toThrow("looped の rounds: 枠の段の、動くかを決めるキー");
});

test("呼んだワークフローが無いときと、呼び出しが輪のときは止める", async () => {
  put("arsenal/weapons/inner.yaml", INNER.replace("include: step-a\n    depends_on: [first]", "workflow: outer\n    depends_on: [first]"));
  await expect(build(repo, "outer")).rejects.toThrow("outer → inner → outer: ワークフローの呼び出しが輪になっている");
  rmSync(join(repo, "arsenal/weapons/inner.yaml"));
  await expect(build(repo, "outer")).rejects.toThrow("outer: 呼んだワークフロー inner（arsenal/weapons/inner.yaml）が無い");
});

test("組んだ位置の控えから、YAML と配置の道具で組む物と同じ図を組む", async () => {
  await writeFigures(repo); // 控え（docs/flows/<名前>.json）を書く
  const strip = (figure: Figure) => ({ ...figure, boxes: figure.boxes.map(({ card: _, ...box }) => box) });
  expect(strip(load(repo, "outer"))).toEqual(strip(await build(repo, "outer")));
  expect(readFileSync(join(repo, "docs/flows/inner.json"), "utf8").endsWith("\n")).toBe(true);
});

// 控えが YAML から組む物と 1 対 1 で合わないときと、YAML から組めないときは、止める。change は、控えを書いた後の一時のリポジトリを変える。
const STALE = "docs/flows/outer.json does not match the workflow definition";
const edit = (change: (placed: Placed) => void) => () => {
  const file = join(repo, "docs/flows/outer.json");
  const placed = JSON.parse(readFileSync(file, "utf8")) as Placed;
  change(placed);
  writeFileSync(file, JSON.stringify(placed));
};
const box = (placed: Placed, id: string) => {
  const found = placed.boxes.find((b) => b.id === id);
  if (found === undefined) throw new Error(`${id} が無い`);
  return found;
};
const STOPS: { name: string; change: () => void; error: string }[] = [
  { name: "ワークフローの定義が無い", change: () => rmSync(join(repo, "arsenal/weapons/outer.yaml")), error: "the workflow outer has no definition (arsenal/weapons/outer.yaml) in this repository" },
  { name: "控えが無い", change: () => rmSync(join(repo, "docs/flows/outer.json")), error: "docs/flows/outer.json is missing" },
  { name: "線が YAML と違う", change: () => put("arsenal/weapons/outer.yaml", OUTER.replace("    depends_on: [call, side]\n", "    depends_on: [call]\n")), error: STALE },
  { name: "線が 1 本多い", change: edit((p) => p.edges.push(p.edges[0] ?? { from: "", to: "", points: [] })), error: STALE },
  { name: "箱の幅が違う", change: edit((p) => (box(p, "side").w += 1)), error: STALE },
  { name: "箱の高さが、カードの中身より低い", change: edit((p) => (box(p, "side").h = 1)), error: STALE },
  { name: "箱の id が重なる", change: edit((p) => p.boxes.push({ ...box(p, "side") })), error: STALE },
  { name: "呼んだワークフローの枠が違う", change: edit((p) => (p.frames[0] = { ...(p.frames[0] ?? { id: "", x: 0, y: 0, w: 0, h: 0 }), kind: "workflow", workflow: "other" })), error: STALE },
  {
    name: "YAML に、図にしていないキーがある",
    change: () => put("arsenal/weapons/outer.yaml", OUTER.replace("    script: collect\n", "    script: collect\n    retry: { max_attempts: 2 }\n")),
    error: "the flow figure of outer cannot be built from its current definition",
  },
];
for (const { name, change, error } of STOPS)
  test(`控えから組めないときは止める: ${name}`, async () => {
    await writeFigures(repo);
    change();
    expect(() => load(repo, "outer")).toThrow(error);
  });

test("check は書かずに作り、控えだけを入れた物と比べ、fix は図と控えを書いて、ワークフローの無い図と控えだけを消す", async () => {
  put(`${FLOWS}/gone.svg`, "");
  put(`${FLOWS}/gone.html`, "");
  put(`${FLOWS}/gone.json`, "{}\n");
  put(`${FLOWS}/outer.json`, "{}\n");
  put(`${FLOWS}/README.md`, "");
  expect(await staleFigures(repo)).toEqual([`${FLOWS}/gone.json`, `${FLOWS}/inner.json`, `${FLOWS}/outer.json`]);
  expect(existsSync(join(repo, FLOWS, "outer.svg"))).toBe(false);
  await writeFigures(repo);
  expect(readdirSync(join(repo, FLOWS)).sort()).toEqual(["README.md", "inner.html", "inner.json", "inner.svg", "outer.html", "outer.json", "outer.svg"]);
  expect(await staleFigures(repo)).toEqual([]);
});

test("check は、作れない図があれば失敗する", async () => {
  put("arsenal/weapons/outer.yaml", OUTER.replace("    script: collect\n", "    script: collect\n    retry: { max_attempts: 2 }\n"));
  await expect(staleFigures(repo)).rejects.toThrow("図にしていないキー（retry）");
});

// 繰り返すワークフロー。rounds の中で work と check を回し、抜けた後に after へ進む。
const LOOPED = `name: looped
nodes:
  - id: rounds
    loop_group:
      max_iterations: 3
      until_bash: 'n=$check.output.n; [ "$n" = 0 ]'
      nodes:
        - id: work
          include: step-a
        - id: check
          script: count
          depends_on: [work]
  - id: after
    script: tally
    depends_on: [rounds]
`;

test("繰り返しは枠にし、中の段を枠の id を頭に付けて枠の中に置き、抜ける条件と上限を YAML の値のまま持つ", async () => {
  put("arsenal/weapons/looped.yaml", LOOPED);
  const figure = await build(repo, "looped");
  expect(ids(figure)).toEqual({ frames: ["rounds"], boxes: ["rounds/work", "rounds/check", "after", "(start)"] });
  expect(figure.frames[0]).toMatchObject({ kind: "loop", loop: ['until_bash: n=$check.output.n; [ "$n" = 0 ]', "max_iterations: 3"] });
  // 外の段は、枠から出る線で、最後の回の出力を読む。
  expect(links(figure)).toEqual(["(start) → rounds", "rounds → after", "rounds/work → rounds/check"]);
  const frame = figure.frames[0];
  if (frame === undefined) throw new Error("枠が無い");
  for (const box of figure.boxes.filter((b) => b.id.startsWith("rounds/"))) {
    expect(box.x).toBeGreaterThanOrEqual(frame.x);
    expect(box.y).toBeGreaterThanOrEqual(frame.y + 48 + 2 * 16); // 中の箱は、見出しと値の 2 行の下から始まる
    expect(box.x + box.card.w).toBeLessThanOrEqual(frame.x + frame.w);
    expect(box.y + box.h).toBeLessThanOrEqual(frame.y + frame.h);
  }
});

test("繰り返しの、図にしていないキーが来たら止める", async () => {
  put("arsenal/weapons/looped.yaml", LOOPED.replace("      max_iterations: 3\n", "      max_iterations: 3\n      retry: 2\n"));
  await expect(build(repo, "looped")).rejects.toThrow("looped の rounds: 繰り返しの図にしていないキー（retry）");
  put("arsenal/weapons/looped.yaml", LOOPED.replace(/ {6}nodes:\n[\s\S]*? {2}- id: after/, "  - id: after"));
  await expect(build(repo, "looped")).rejects.toThrow("looped の rounds: 繰り返しの図にしていないキー（nodes が無い）");
  put("arsenal/weapons/looped.yaml", "name: looped\nnodes:\n  - id: rounds\n    loop_group: 3\n");
  await expect(build(repo, "looped")).rejects.toThrow("looped の rounds: 繰り返しの図にしていない形");
});
