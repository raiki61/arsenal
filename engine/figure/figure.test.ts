// 流れの図の、組む関数（build）と、全部の図を作る関数（figures）のテスト。一時のリポジトリに小さなワークフローを置いて組み、箱と線の数と対応、呼んだワークフローの枠、止まる所、書くファイルと消すファイルを見る。
// 位置の値（配置の道具が決める物）と、描いた字は、ここでは見ない。描いた字は、見る人が手元で作って目で見る。
import { afterAll, afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { build, type Figure, FLOWS, figures } from "./figure";

let repo: string;

const STEP = `name: step-a
nodes:
  - id: assemble
    script: assemble
    runtime: bun
    with:
      system: [personas/a]
      prompt: [instructions/b]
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
  put("aliases.yaml", 'aliases:\n  "@m": { provider: claude, model: opus, effort: high }\n');
  put("materials/personas/a.md", "# 役 A\n");
  put("materials/instructions/b.md", "手順 B\n");
  put("components/step-a.yaml", STEP);
  put("weapons/inner.yaml", INNER);
  put("weapons/outer.yaml", OUTER);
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
  expect(ids(figure)).toEqual({ frames: ["call"], boxes: ["collect", "side", "call/first", "call/second", "last", "(入力)", "(返す)"] });
  expect(figure.frames[0]).toMatchObject({ kind: "workflow", workflow: "inner" });
  // 呼んだワークフローへの線は枠に入り、親へ返す線は、呼んだワークフローの returns の段から出る。入口の札から、前を待たない段へ線を引く。
  expect(links(figure)).toEqual(["(入力) → collect", "(入力) → side", "call/first → call/second", "call/second → last", "collect → call", "last → (返す)", "side → last"]);
});

test("箱は枠の中に、線の端は箱の縁に収まる", async () => {
  const figure = await build(repo, "outer");
  const frame = figure.frames[0];
  if (frame === undefined) throw new Error("枠が無い");
  for (const box of figure.boxes.filter((b) => b.id.startsWith("call/"))) {
    expect(box.x).toBeGreaterThanOrEqual(frame.x);
    expect(box.y).toBeGreaterThanOrEqual(frame.y);
    expect(box.x + box.w).toBeLessThanOrEqual(frame.x + frame.w);
    expect(box.y + box.h).toBeLessThanOrEqual(frame.y + frame.h);
  }
  const area = new Map([...figure.boxes, ...figure.frames].map((b) => [b.id, b]));
  const near = (id: string, p: { x: number; y: number }) => {
    const b = area.get(id);
    if (b === undefined) throw new Error(`${id} が無い`);
    return p.x >= b.x - 1 && p.x <= b.x + b.w + 1 && p.y >= b.y - 1 && p.y <= b.y + b.h + 1;
  };
  for (const edge of figure.edges) {
    expect([edge.from, near(edge.from, edge.points[0] ?? { x: -1e9, y: 0 })]).toEqual([edge.from, true]);
    expect([edge.to, near(edge.to, edge.points.at(-1) ?? { x: -1e9, y: 0 })]).toEqual([edge.to, true]);
  }
});

test("ステップのカードだけが、押すと開く文を持つ", async () => {
  const figure = await build(repo, "outer");
  expect(figure.boxes.filter((b) => b.card.dialog !== undefined).map((b) => b.id)).toEqual(["side", "call/first", "call/second", "last"]);
});

test("図にしていないキーが来たら、黙って落とさずに止める", async () => {
  put("weapons/outer.yaml", OUTER.replace("    script: collect\n", '    script: collect\n    when: "true"\n'));
  await expect(build(repo, "outer")).rejects.toThrow("outer の collect: 図にしていないキー（when）");
  put("components/step-a.yaml", STEP.replace("    context: fresh\n", "    context: fresh\n    hooks: {}\n"));
  await expect(build(repo, "inner")).rejects.toThrow("step-a の run: 図にしていないキー（hooks）");
});

test("呼んだワークフローが無いときと、呼び出しが輪のときは止める", async () => {
  put("weapons/inner.yaml", INNER.replace("include: step-a\n    depends_on: [first]", "workflow: outer\n    depends_on: [first]"));
  await expect(build(repo, "outer")).rejects.toThrow("outer → inner → outer: ワークフローの呼び出しが輪になっている");
  rmSync(join(repo, "weapons/inner.yaml"));
  await expect(build(repo, "outer")).rejects.toThrow("outer: 呼んだワークフロー inner（weapons/inner.yaml）が無い");
});

test("check は書かずに作るだけにし、fix は図を書いて、ワークフローの無い図だけを消す", async () => {
  put(`${FLOWS}/gone.svg`, "");
  put(`${FLOWS}/gone.html`, "");
  put(`${FLOWS}/outer.json`, "{}"); // 図のほかのファイル（PR #66 の配置の保存など）には触らない
  put(`${FLOWS}/README.md`, "");
  expect(await figures(repo, true)).toEqual([]);
  expect(existsSync(join(repo, FLOWS, "outer.svg"))).toBe(false);
  await figures(repo, false);
  expect(readdirSync(join(repo, FLOWS)).sort()).toEqual(["README.md", "inner.html", "inner.svg", "outer.html", "outer.json", "outer.svg"]);
});

test("check は、作れない図があれば失敗する", async () => {
  put("weapons/outer.yaml", OUTER.replace("    script: collect\n", '    script: collect\n    when: "true"\n'));
  await expect(figures(repo, true)).rejects.toThrow("図にしていないキー（when）");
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
  put("weapons/looped.yaml", LOOPED);
  const figure = await build(repo, "looped");
  expect(ids(figure)).toEqual({ frames: ["rounds"], boxes: ["rounds/work", "rounds/check", "after", "(入力)"] });
  expect(figure.frames[0]).toMatchObject({ kind: "loop", loop: ['until_bash: n=$check.output.n; [ "$n" = 0 ]', "max_iterations: 3"] });
  // 外の段は、枠から出る線で、最後の回の出力を読む。
  expect(links(figure)).toEqual(["(入力) → rounds", "rounds → after", "rounds/work → rounds/check"]);
  const frame = figure.frames[0];
  if (frame === undefined) throw new Error("枠が無い");
  for (const box of figure.boxes.filter((b) => b.id.startsWith("rounds/"))) {
    expect(box.x).toBeGreaterThanOrEqual(frame.x);
    expect(box.y).toBeGreaterThanOrEqual(frame.y + 48 + 2 * 16); // 中の箱は、見出しと値の 2 行の下から始まる
    expect(box.x + box.w).toBeLessThanOrEqual(frame.x + frame.w);
    expect(box.y + box.h).toBeLessThanOrEqual(frame.y + frame.h);
  }
});

test("繰り返しの、図にしていないキーが来たら止める", async () => {
  put("weapons/looped.yaml", LOOPED.replace("      max_iterations: 3\n", "      max_iterations: 3\n      retry: 2\n"));
  await expect(build(repo, "looped")).rejects.toThrow("looped の rounds: 繰り返しの図にしていないキー（retry）");
  put("weapons/looped.yaml", LOOPED.replace(/ {6}nodes:\n[\s\S]*? {2}- id: after/, "  - id: after"));
  await expect(build(repo, "looped")).rejects.toThrow("looped の rounds: 繰り返しの図にしていないキー（nodes が無い）");
  put("weapons/looped.yaml", "name: looped\nnodes:\n  - id: rounds\n    loop_group: 3\n");
  await expect(build(repo, "looped")).rejects.toThrow("looped の rounds: 繰り返しの図にしていない形");
});
