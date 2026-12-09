// 実行の再生の、出来事の並び（timeline）のテスト。一時のリポジトリに小さなワークフローを置き、Archon の実行の要約と記録の小さな見本を手で作って渡す。
// 見本の形は、Archon v0.18.0 の workflow get --json --verbose と workflow logs の実物から、読む所だけを残した物（検証記録の検証 26）。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { type Row, type Run, timeline } from "./timeline";

let repo: string;
const put = (file: string, body: string) => {
  mkdirSync(dirname(join(repo, file)), { recursive: true });
  writeFileSync(join(repo, file), body);
};
// スクリプト collect の後に、ステップ step-a を取り込んだ look が動く。look は、collect の出力とワークフローの入力 goal を、入力 input で受け取る。
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "timeline-"));
  put(
    "weapons/w.yaml",
    'name: w\ninputs: { goal: {} }\nnodes:\n  - id: collect\n    script: collect\n  - id: look\n    include: step-a\n    depends_on: [collect]\n    with: { input: "goal $INPUTS.goal\\ndiff $collect.output" }\n',
  );
  put(
    "components/step-a.yaml",
    'name: step-a\nreturns: run\nnodes:\n  - id: assemble\n    script: assemble\n  - id: run\n    depends_on: [assemble]\n    model: "@m"\n    systemPrompt: $assemble.output.system\n    prompt: "$assemble.output.prompt\\n# input\\n$INPUTS.input\\n"\n',
  );
});
afterEach(() => rmSync(repo, { recursive: true }));

const at = (s: number) => new Date(Date.UTC(2026, 11, 9, 0, 0, s)).toISOString();
const LONG = `${"x".repeat(3000)}END`; // 記録の行では末尾 2,000 字に切れる長さ
const ASSEMBLED = JSON.stringify({ system: "you are A", prompt: "do B" });
const ANSWER = { findings: [{ problem: "p" }] };
const run = (over: Partial<Run> = {}): Run => ({
  workflow_name: "w",
  status: "completed",
  metadata: { inputs: { goal: "fix it" } },
  nodes: [
    { nodeId: "collect", state: "completed", output: LONG, outputTruncated: false },
    { nodeId: "look__assemble", state: "completed", output: ASSEMBLED },
    { nodeId: "look__run", state: "completed", output: JSON.stringify(ANSWER) },
  ],
  ...over,
});
const event = (s: number, step: string, e: Record<string, unknown>): Row => ({ type: "provider_event", ts: at(s), step, event: e });
const rows = (middle: Row[]): Row[] => [
  { type: "workflow_start", ts: at(0) },
  { type: "node_start", ts: at(0), step: "collect" },
  { type: "exec_output", ts: at(1), step: "collect" },
  { type: "node_complete", ts: at(1), step: "collect" },
  { type: "node_start", ts: at(1), step: "look__assemble" },
  { type: "exec_output", ts: at(1), step: "look__assemble" },
  { type: "node_complete", ts: at(1), step: "look__assemble" },
  { type: "node_start", ts: at(2), step: "look__run" },
  ...middle,
  { type: "node_complete", ts: at(9), step: "look__run" },
  { type: "workflow_complete", ts: at(9), cost_usd: 0.5 },
];
const answer = (s: number, value: unknown) => event(s, "look__run", { type: "tool_call", toolCallId: `so${s}`, name: "StructuredOutput", rawInput: value });

test("成功した実行: 箱ごとに出来事を並べ、AI に渡した文を、実行の値で切らずに組み直す", () => {
  const tl = timeline(repo, "r1", run(), rows([event(3, "look__run", { type: "agent_message_chunk", text: "reading" }), answer(8, ANSWER)]));
  expect(tl).toMatchObject({ workflow: "w", run: "r1", status: "completed", total: 9000, cost: 0.5, inputs: { goal: "fix it" } });
  const [collect, look] = tl.steps;
  expect(collect).toMatchObject({ id: "collect", kind: "exec", state: "done", from: 0, to: 1000 });
  expect(collect?.items).toEqual([{ t: 1000, k: "out", text: LONG }]); // 記録の行ではなく、実行の要約の全文
  expect(look).toMatchObject({ id: "look", kind: "agent", state: "done", from: 1000, to: 9000, deps: ["collect"] });
  expect(look?.items.map((item) => item.k)).toEqual(["system", "prompt", "say", "answer"]);
  const prompt = look?.items.find((item) => item.k === "prompt");
  expect(prompt).toEqual({
    t: 2000,
    k: "prompt",
    parts: [
      { text: "do B", ref: "$assemble.output.prompt" },
      { text: "\n# input\n" },
      { text: "goal " },
      { text: "fix it", ref: "$INPUTS.goal" },
      { text: "\ndiff " },
      { text: LONG, ref: "$collect.output" },
      { text: "\n" },
    ],
  });
  expect(look?.items.at(-1)).toEqual({ t: 8000, k: "answer", value: ANSWER, used: true });
});

test("記録の側で切れた値と、記録に無い値には、印を付ける", () => {
  const cut = run({ metadata: {}, nodes: [{ nodeId: "collect", state: "completed", output: "tail", outputTruncated: true }, ...run().nodes.slice(1)] });
  const prompt = timeline(repo, "r", cut, rows([])).steps[1]?.items.find((item) => item.k === "prompt");
  expect(prompt?.k === "prompt" && prompt.parts.filter((p) => p.ref !== undefined && p.ref !== "$assemble.output.prompt")).toEqual([
    { text: "$INPUTS.goal", ref: "$INPUTS.goal", missing: true },
    { text: "tail", ref: "$collect.output", truncated: true },
  ]);
});

test("失敗した実行: 失敗した箱と、飛ばされた箱と、失敗の訳を出す", () => {
  const failed: Row[] = [
    { type: "workflow_start", ts: at(0) },
    { type: "node_start", ts: at(0), step: "collect" },
    { type: "node_error", ts: at(1), step: "collect", error: "exit 1: BASE_BRANCH is not set" },
    { type: "node_skipped", ts: at(1), step: "look__assemble", cause: { kind: "upstream_failed", origin: "collect" } },
    { type: "node_skipped", ts: at(1), step: "look__run", cause: { kind: "upstream_failed", origin: "collect" } },
    { type: "workflow_error", ts: at(1), error: "node collect failed" },
  ];
  const tl = timeline(repo, "r2", run({ status: "failed", nodes: [{ nodeId: "collect", state: "failed" }] }), failed);
  expect(tl.failure).toBe("node collect failed");
  expect(tl.steps.map((s) => [s.id, s.state])).toEqual([
    ["collect", "failed"],
    ["look", "skipped"],
  ]);
  expect(tl.steps[0]?.items).toEqual([{ t: 1000, k: "error", text: "collect: exit 1: BASE_BRANCH is not set" }]);
  expect(tl.steps[1]?.items).toEqual([{ t: 1000, k: "skipped", text: '{"kind":"upstream_failed","origin":"collect"}' }]);
});

test("答えを 2 回出した AI: どちらも出し、ワークフローが使った方に印を付ける", () => {
  const first = { findings: [] };
  const items = timeline(repo, "r", run(), rows([answer(4, first), answer(8, ANSWER)])).steps[1]?.items.filter((item) => item.k === "answer");
  expect(items).toEqual([
    { t: 4000, k: "answer", value: first, used: false },
    { t: 8000, k: "answer", value: ANSWER, used: true },
  ]);
});

test("下請けのある実行: 頼みと返事を対にし、返事は 1 度だけ出し、ツールの呼び出しの持ち主を付ける", () => {
  const middle = [
    event(3, "look__run", { type: "tool_call", toolCallId: "a1", name: "Agent", rawInput: { description: "hunt", subagent_type: "x:hunter", run_in_background: false, prompt: "look at it" } }),
    event(3, "look__run", { type: "subtask", status: "started", parentToolCallId: "a1" }),
    event(4, "look__run", { type: "tool_call", toolCallId: "t1", name: "Read", rawInput: { file_path: "/a.ts" } }), // 返るまで待つ下請けの間の呼び出し
    event(5, "look__run", { type: "tool_call", toolCallId: "a2", name: "Agent", rawInput: { description: "second", subagent_type: "general-purpose", prompt: "more" } }),
    event(5, "look__run", { type: "subtask", status: "started", parentToolCallId: "a2" }),
    event(6, "look__run", { type: "tool_call", toolCallId: "t2", name: "Grep", rawInput: { pattern: "foo" } }), // 2 つ動いていて、決められない
    event(6, "look__run", { type: "tool_call", toolCallId: "t3", name: "Glob", rawInput: { pattern: "*.ts" } }),
    event(6, "look__run", { type: "subtask", status: "running", parentToolCallId: "a2", lastToolName: "Glob" }), // 直前の Glob は a2 の物
    event(7, "look__run", { type: "agent_message_chunk", text: "found two" }), // 下請けの返事が、頼んだ AI の発言にも入る
    event(7, "look__run", { type: "subtask", status: "completed", parentToolCallId: "a1", summary: "found two" }),
  ];
  const items = timeline(repo, "r", run(), rows([...middle, answer(8, ANSWER)])).steps[1]?.items ?? [];
  expect(items.filter((item) => ["ask", "reply", "tool", "say"].includes(item.k))).toEqual([
    { t: 3000, k: "ask", id: "a1", to: "hunt", type: "x:hunter", text: "look at it" },
    { t: 4000, k: "tool", name: "Read", line: "/a.ts", by: "a1" },
    { t: 5000, k: "ask", id: "a2", to: "second", type: "general-purpose", text: "more" },
    { t: 6000, k: "tool", name: "Grep", line: "foo", unsure: true },
    { t: 6000, k: "tool", name: "Glob", line: "*.ts", by: "a2" },
    { t: 7000, k: "reply", id: "a1", text: "found two" },
  ]);
});

test("記録の長い空白を 1 行にまとめる", () => {
  const items = timeline(repo, "r", run(), rows([answer(8, ANSWER)])).steps[1]?.items ?? [];
  expect(items.map((item) => item.k)).toEqual(["system", "prompt", "answer"]);
  const long = timeline(repo, "r", run(), [...rows([]).slice(0, -2), { type: "node_complete", ts: at(30), step: "look__run" }]).steps[1]?.items ?? [];
  expect(long.at(-1)).toEqual({ t: 2001, k: "wait", d: 28000 });
});

test("今の定義に無いノードの記録と、繰り返しの記録は、黙って落とさずに止める", () => {
  expect(() => timeline(repo, "r", run(), [{ type: "node_start", ts: at(0), step: "gone" }])).toThrow("node gone, which the current definition (weapons/w.yaml) does not have");
  expect(() => timeline(repo, "r", run(), [{ type: "node_start", ts: at(0), step: "collect", execution: { invocation: { loopPath: [{ group: "g" }] } } }])).toThrow(
    "node collect ran in a loop or a fan-out",
  );
});
