// 実行の再生の、出来事の並び（timeline）のテスト。一時のリポジトリに小さなワークフローを置いて流れの図を組み、Archon の実行の要約と記録の小さな見本を手で作って渡す。
// 見本の形は、Archon v0.18.0 の workflow get --json --verbose と workflow logs の実物から、読む所だけを残した物（検証記録の検証 31。繰り返しの記録は検証 35）。
import { afterAll, afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { build } from "../figure/figure";
import { type Origin, type Row, type Run, readEvent, readRows, readRun } from "./archon";
import { Player } from "./template/player";
import { deliveries } from "./template/state";
import { type Timeline, timeline } from "./timeline";

let repo: string;
const put = (file: string, body: string) => {
  mkdirSync(dirname(join(repo, file)), { recursive: true });
  writeFileSync(join(repo, file), body);
};
// スクリプト collect の後に、ステップ step-a を取り込んだ look が動く。look は、collect の出力とワークフローの入力 goal を、入力 input で受け取る。入力 goal の既定の値は "by default"。
// 図を組むのに要る、モデルの別名と部品も置く。
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "timeline-"));
  put("arsenal/aliases.yaml", 'aliases:\n  "@m": { provider: claude, model: opus, effort: high }\n');
  put("arsenal/prompts/adapters/a.md", "you are A\n");
  put("arsenal/prompts/core/b.md", "do B\n");
  put(
    "arsenal/weapons/w.yaml",
    'name: w\ninputs: { goal: { default: "by default" } }\nnodes:\n  - id: collect\n    script: collect\n  - id: look\n    include: step-a\n    depends_on: [collect]\n    with: { input: "goal $INPUTS.goal\\ndiff $collect.output" }\n',
  );
  put(
    "arsenal/components/step-a.yaml",
    'name: step-a\nreturns: run\nnodes:\n  - id: assemble\n    script: assemble\n    with: { system: [adapters/a], prompt: [core/b] }\n  - id: run\n    depends_on: [assemble]\n    model: "@m"\n    systemPrompt: $assemble.output.system\n    prompt: "$assemble.output.prompt\\n# input\\n$INPUTS.input\\n"\n',
  );
});
afterEach(() => rmSync(repo, { recursive: true }));
afterAll(() => {
  globalThis.onmessage = null; // elkjs が置く受け口を外す（engine/figure/figure.ts の終わりと同じ訳）
});
// 今の一時のリポジトリの定義から図を組み、記録を並べる。
const play = async (run: Run, rows: Row[]) => timeline(await build(repo, "w"), run, rows);

const at = (s: number) => new Date(Date.UTC(2026, 11, 9, 0, 0, s)).toISOString();
const LONG = `${"x".repeat(3000)}END`; // 記録の行では末尾 2,000 字に切れる長さ
const ASSEMBLED = JSON.stringify({ system: "you are A", prompt: "do B" });
const ANSWER = { findings: [{ problem: "p" }] };
const run = (over: Partial<Run> = {}): Run => ({
  workflow_name: "w",
  status: "completed",
  inputs: { goal: "fix it" },
  nodes: [
    { nodeId: "collect", output: { text: LONG } },
    { nodeId: "look__assemble", output: { text: ASSEMBLED } },
    { nodeId: "look__run", output: { text: JSON.stringify(ANSWER) } },
  ],
  rounds: [],
  ...over,
});
// 見本の記録の行。loop と fanOut を書かない行は、繰り返しと fan-out の外の行。
type Line = Omit<Row, "loop" | "fanOut"> & Partial<Pick<Row, "loop" | "fanOut">>;
const lines = (list: Line[]): Row[] => list.map((row) => ({ loop: [], fanOut: false, ...row }));
// AI のツールの出来事の行。出来事は、Archon の形で書き、境目（readEvent）で読んだ物を入れる
const event = (s: number, step: string, e: Record<string, unknown>): Line => {
  const read = readEvent(e);
  return { type: "provider_event", ts: at(s), step, ...(read === undefined ? {} : { event: read }) };
};
const rows = (middle: Line[]): Row[] =>
  lines([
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
  ]);
const answer = (s: number, value: unknown) => event(s, "look__run", { type: "tool_call", toolCallId: `so${s}`, name: "StructuredOutput", rawInput: value });

test("成功した実行: 箱ごとに出来事を並べ、AI に渡した文を、実行の値で切らずに組み直す", async () => {
  const tl = await play(run(), rows([event(3, "look__run", { type: "agent_message_chunk", text: "reading" }), answer(8, ANSWER)]));
  expect(tl).toMatchObject({ workflow: "w", status: "completed", total: 9000, cost: 0.5 });
  expect(Object.hasOwn(tl, "inputs")).toBe(false); // 実行に渡した入力は、文に入った所のほかには、ページに入れない
  const [collect, look] = tl.steps;
  expect(collect).toMatchObject({ id: "collect", kind: "exec", state: "done", from: 0, to: 1000, deps: [] }); // 入口の札からの線は、依存に数えない
  expect(collect?.items).toEqual([{ t: 1000, k: "out", text: LONG }]); // 記録の行ではなく、実行の要約の全文
  expect(look).toMatchObject({ id: "look", kind: "agent", state: "done", from: 1000, to: 9000, deps: ["collect"] });
  expect(look?.items.map((item) => item.k)).toEqual(["system", "prompt", "say", "answer"]);
  const prompt = look?.items.find((item) => item.k === "prompt");
  expect(prompt).toEqual({
    t: 2000,
    k: "prompt",
    parts: [
      { ref: "$assemble.output.prompt", text: "do B" },
      { text: "\n# input\n" },
      { text: "goal " },
      { ref: "$INPUTS.goal", text: "fix it" },
      { text: "\ndiff " },
      { ref: "$collect.output", text: LONG },
      { text: "\n" },
    ],
  });
  expect(look?.items.at(-1)).toEqual({ t: 8000, k: "answer", value: ANSWER, used: true });
});

test("取り込んだステップに returns: が無ければ、最後のノードで箱が済み、ワークフローが返す箱にだけ、返す印を付ける", async () => {
  put("arsenal/components/step-a.yaml", readFileSync(join(repo, "arsenal/components/step-a.yaml"), "utf8").replace("returns: run\n", ""));
  const plain = await play(run(), rows([answer(8, ANSWER)]));
  expect(plain.steps[1]).toMatchObject({ state: "done", to: 9000 });
  expect(plain.steps.map((step) => step.returns)).toEqual([undefined, undefined]); // ワークフローが returns: を書いていない
  put("arsenal/weapons/w.yaml", `${readFileSync(join(repo, "arsenal/weapons/w.yaml"), "utf8")}returns: look\n`);
  expect((await play(run(), rows([answer(8, ANSWER)]))).steps.map((step) => step.returns)).toEqual([undefined, true]);
});

const refs = (tl: Timeline, step = 1) => {
  const prompt = tl.steps[step]?.items.find((item) => item.k === "prompt");
  return prompt?.k === "prompt" ? prompt.parts.filter((p) => "ref" in p && p.ref !== "$assemble.output.prompt") : [];
};
test("記録の側で切れた値には印を付け、渡されなかった入力には、定義の既定の値を入れる", async () => {
  const cut = run({ inputs: {}, nodes: [{ nodeId: "collect", output: { text: "tail", truncated: true } }, ...run().nodes.slice(1)] });
  expect(refs(await play(cut, rows([])))).toEqual([
    { ref: "$INPUTS.goal", text: "by default" },
    { ref: "$collect.output", text: "tail", truncated: true },
  ]);
  // 記録に渡した入力が無ければ、渡されたかも分からないので、既定の値を入れない
  expect(refs(await play(run({ inputs: undefined }), rows([])))[0]).toEqual({ ref: "$INPUTS.goal", missing: true });
});

test("記録から分からない物は、空や「使わなかった」にせず、分からないと印を付ける", async () => {
  put(
    "arsenal/weapons/w.yaml",
    readFileSync(join(repo, "arsenal/weapons/w.yaml"), "utf8").replace(' { default: "by default" }', " {}").replace("diff $collect.output", "diff $collect.output.files in $ARTIFACTS_DIR"),
  );
  const cut = run({ inputs: undefined, nodes: [{ nodeId: "collect", output: { text: '{"fi', truncated: true } }] }); // look__run の出力も無い
  const tl = await play(cut, rows([answer(8, ANSWER)]));
  expect(refs(tl)).toEqual([
    { ref: "$INPUTS.goal", missing: true },
    { ref: "$collect.output.files", missing: true, truncated: true },
    { ref: "$ARTIFACTS_DIR", missing: true },
  ]);
  expect(tl.steps[1]?.items.at(-1)).toEqual({ t: 8000, k: "answer", value: ANSWER }); // 使ったかは決められない
  // 出力が JSON として読めなければ、答えを 2 回出しても、どちらも「使わなかった」にしない
  const unread = run({ nodes: [{ nodeId: "look__run", output: { text: '{"findings": [', truncated: true } }] });
  const twice = (await play(unread, rows([answer(4, {}), answer(8, ANSWER)]))).steps[1]?.items.filter((item) => item.k === "answer");
  expect(twice?.map((item) => "used" in item)).toEqual([false, false]);
  const none = await play(run({ nodes: [] }), rows([]));
  expect(none.steps[0]?.items).toEqual([{ t: 1000, k: "out", missing: true }]);
  // スクリプトの出力は、値の記号と同じ決まりで、物か並びだけを形のある値にし、JSON の単独の値（数など）は文のまま
  const scalar = await play(run({ nodes: [{ nodeId: "collect", output: { text: "42" } }] }), rows([]));
  expect(scalar.steps[0]?.items).toEqual([{ t: 1000, k: "out", text: "42" }]);
});

test("取り込んだステップは、返すノードが済んだときに済み、返すノードが飛ばされたら飛ばしになる", async () => {
  const head = rows([]).slice(0, 7); // look__assemble が済むまで
  const look = async (more: Line[]) => (await play(run({ status: "running" }), lines([...head, ...more]))).steps[1];
  expect(await look([])).toMatchObject({ state: "running", from: 1000 });
  expect(await look([{ type: "node_skipped", ts: at(2), step: "look__run", cause: { kind: "when" } }])).toMatchObject({ state: "skipped", from: 1000 });
  expect(await look([{ type: "node_error", ts: at(2), step: "look__run", error: "boom" }])).toMatchObject({ state: "failed", from: 1000, to: 2000 });
});

test("失敗した実行: 失敗した箱と、飛ばされた箱と、失敗の訳を出す", async () => {
  const failed = lines([
    { type: "workflow_start", ts: at(0) },
    { type: "node_start", ts: at(0), step: "collect" },
    { type: "node_error", ts: at(1), step: "collect", error: "exit 1: BASE_BRANCH is not set" },
    { type: "node_skipped", ts: at(1), step: "look__assemble", cause: { kind: "upstream_failed", origin: "collect" } },
    { type: "node_skipped", ts: at(1), step: "look__run", cause: { kind: "upstream_failed", origin: "collect" } },
    { type: "workflow_error", ts: at(1), error: "node collect failed" },
  ]);
  const tl = await play(run({ status: "failed", nodes: [{ nodeId: "collect" }] }), failed);
  expect(tl.failure).toBe("node collect failed");
  expect(tl.steps.map((s) => [s.id, s.state])).toEqual([
    ["collect", "failed"],
    ["look", "skipped"],
  ]);
  expect(tl.steps[0]?.items).toEqual([{ t: 1000, k: "error", node: "collect", error: "exit 1: BASE_BRANCH is not set" }]);
  expect(tl.steps[1]?.items).toEqual([{ t: 1000, k: "skipped", cause: { kind: "upstream_failed", origin: "collect" } }]);
});

test("答えを 2 回出した AI: どちらも出し、ワークフローが使った方に印を付ける", async () => {
  const first = { findings: [] };
  const items = (await play(run(), rows([answer(4, first), answer(8, ANSWER)]))).steps[1]?.items.filter((item) => item.k === "answer");
  expect(items).toEqual([
    { t: 4000, k: "answer", value: first, used: false },
    { t: 8000, k: "answer", value: ANSWER, used: true },
  ]);
});

// 同じ会話を続ける 2 つ目の AI のノード（followup）を、ステップ step-a に足す。ステップは followup の出力を返す。記録の形は、Archon v0.18.0 の、判定のステップの実物の記録（続きのノードの node_start の execution.binding.sessionOrigin が resumed）の、読む所だけを残した物。
const FOLLOWED = { findings: [{ problem: "p" }, { problem: "q" }] };
const followed = (origin?: Origin): Row[] =>
  lines([
    ...rows([]).slice(0, 7), // look__assemble が済むまで
    { type: "node_start", ts: at(2), step: "look__run", origin: "fresh" },
    answer(4, ANSWER),
    { type: "node_complete", ts: at(4), step: "look__run" },
    { type: "node_start", ts: at(5), step: "look__followup", ...(origin === undefined ? {} : { origin }) },
    event(8, "look__followup", { type: "tool_call", toolCallId: "so8", name: "StructuredOutput", rawInput: FOLLOWED }),
    { type: "node_complete", ts: at(9), step: "look__followup" },
    { type: "workflow_complete", ts: at(9), cost_usd: 0.5 },
  ]);
const withFollowup = () =>
  put(
    "arsenal/components/step-a.yaml",
    readFileSync(join(repo, "arsenal/components/step-a.yaml"), "utf8")
      .replace("returns: run", "returns: followup")
      .replace("prompt: [core/b] }", "prompt: [core/b], followup: [core/b] }")
      .concat('  - id: followup\n    depends_on: [run]\n    context: { resume: run }\n    model: "@m"\n    systemPrompt: $assemble.output.system\n    prompt: "$assemble.output.followup\\n"\n'),
  );
const done = { nodeId: "look__followup", output: { text: JSON.stringify(FOLLOWED) } };

test("同じ会話を続ける 2 つ目の AI のノード: 1 つ目の答えは代わられて渡らず、2 つ目の答えが使われ、2 つ目に渡した文に続けた元を付ける", async () => {
  withFollowup();
  const look = (await play(run({ nodes: [...run().nodes, done] }), followed("resumed"))).steps[1];
  expect(look).toMatchObject({ state: "done", from: 1000, to: 9000 }); // 返すノード（followup）が済んだときに済む
  const resumes = { node: "look__run", origin: "resumed" as const };
  expect(look?.items.map((item) => (item.k === "system" || item.k === "prompt" ? { k: item.k, resumes: item.resumes } : item))).toEqual([
    { k: "system", resumes: undefined },
    { k: "prompt", resumes: undefined },
    { t: 4000, k: "answer", value: ANSWER, used: false },
    { k: "system", resumes },
    { k: "prompt", resumes },
    { t: 8000, k: "answer", value: FOLLOWED, used: true },
  ]);
  // 記録が、続けたと書いていなければ、続けた元だけを付け、記録の会話の始まり方は省く
  const unsaid = (await play(run({ nodes: [...run().nodes, done] }), followed())).steps[1]?.items.find((item) => item.k === "prompt" && item.resumes !== undefined);
  expect(unsaid?.k === "prompt" && unsaid.resumes).toEqual({ node: "look__run" });
  // 2 つ目が出力を出さなくても（失敗した）、箱が渡すのは 2 つ目の出力なので、1 つ目の答えは使われない
  const broke = lines([...followed("resumed").slice(0, 11), { type: "node_error", ts: at(6), step: "look__followup", error: "boom" }, { type: "workflow_error", ts: at(6), error: "boom" }]);
  const failed = (await play(run({ status: "failed", nodes: [...run().nodes, { nodeId: "look__followup" }] }), broke)).steps[1];
  expect(failed).toMatchObject({ state: "failed", to: 6000 });
  expect(failed?.items.filter((item) => item.k === "answer")).toEqual([{ t: 4000, k: "answer", value: ANSWER, used: false }]);
});

test("サブエージェントのある実行: 頼みと返事を対にし、返事は 1 度だけ出し、ツールの呼び出しの持ち主を付ける", async () => {
  const middle = [
    event(3, "look__run", { type: "tool_call", toolCallId: "a1", name: "Agent", rawInput: { description: "hunt", subagent_type: "x:hunter", run_in_background: false, prompt: "look at it" } }),
    event(3, "look__run", { type: "subtask", status: "started", parentToolCallId: "a1" }),
    event(4, "look__run", { type: "tool_call", toolCallId: "t1", name: "Read", rawInput: { file_path: "/a.ts" } }), // 返るまで待つサブエージェントの間の呼び出し
    event(5, "look__run", { type: "tool_call", toolCallId: "a2", name: "Agent", rawInput: { description: "second", subagent_type: "general-purpose", prompt: "more" } }),
    event(5, "look__run", { type: "subtask", status: "started", parentToolCallId: "a2" }),
    event(6, "look__run", { type: "tool_call", toolCallId: "t2", name: "Grep", rawInput: { pattern: "foo" } }), // 2 つ動いていて、決められない
    event(6, "look__run", { type: "tool_call", toolCallId: "t3", name: "Glob", rawInput: { pattern: "*.ts" } }),
    event(6, "look__run", { type: "subtask", status: "running", parentToolCallId: "a2", lastToolName: "Glob" }), // 直前の Glob は a2 の物
    event(7, "look__run", { type: "agent_message_chunk", text: "found two" }), // サブエージェントの返事が、頼んだ AI の発言にも入る
    event(7, "look__run", { type: "subtask", status: "completed", parentToolCallId: "a1", summary: "found two" }),
  ];
  const items = (await play(run(), rows([...middle, answer(8, ANSWER)]))).steps[1]?.items ?? [];
  expect(items.filter((item) => ["ask", "reply", "tool", "say"].includes(item.k))).toEqual([
    { t: 3000, k: "ask", id: "a1", to: "hunt", type: "x:hunter", text: "look at it" },
    { t: 4000, k: "tool", name: "Read", line: "/a.ts", who: { sub: "a1" } },
    { t: 5000, k: "ask", id: "a2", to: "second", text: "more" }, // 既定の種類は省く
    { t: 6000, k: "tool", name: "Grep", line: "foo", who: "unsure" },
    { t: 6000, k: "tool", name: "Glob", line: "*.ts", who: { sub: "a2" } },
    { t: 7000, k: "reply", id: "a1", text: "found two" },
  ]);
});

test("記録の長い空白を 1 行にまとめる", async () => {
  const long = (await play(run(), lines([...rows([]).slice(0, -2), { type: "node_complete", ts: at(30), step: "look__run" }]))).steps[1]?.items ?? [];
  expect(long.at(-1)).toEqual({ t: 2001, k: "wait", d: 28000 });
});

test("やり直しと、ツールの失敗と、知らない AI のツールを、行にする", async () => {
  const middle: Line[] = [
    event(3, "look__run", { type: "tool_call", toolCallId: "t1", name: "Bash", rawInput: { command: "false" } }),
    event(3, "look__run", { type: "tool_call_update", toolCallId: "t1", status: "failed", output: "exit 1" }),
    { type: "node_error", ts: at(4), step: "look__run", error: "transient" },
    { type: "node_start", ts: at(5), step: "look__run" },
    event(6, "look__run", { type: "tool_call", toolCallId: "t2", name: "shell", rawInput: { cmd: ["ls"] } }), // ほかの AI の名前と欄
  ];
  const step = (await play(run(), rows([...middle, answer(8, ANSWER)]))).steps[1];
  expect((step?.items ?? []).filter((item) => ["tool", "fail", "round", "error"].includes(item.k))).toEqual([
    { t: 3000, k: "tool", name: "Bash", line: "false", who: "ai" },
    { t: 3000, k: "fail", text: "exit 1" },
    { t: 4000, k: "error", node: "look__run", error: "transient" },
    { t: 5000, k: "round", node: "look__run", attempt: 2 },
    { t: 6000, k: "tool", name: "shell", line: '{"cmd":["ls"]}', who: "ai" },
  ]);
  expect(step?.state).toBe("done");
});

// 繰り返し rounds の中で、step-a を取り込んだ look と、スクリプト check が回ごとに動き、look は前の回の check の出力の why を受け取る。collect が前に、after が後に動く
const LOOPED =
  "name: w\nnodes:\n  - id: collect\n    script: collect\n  - id: rounds\n    depends_on: [collect]\n    loop_group:\n      max_iterations: 2\n      until_bash: 'true'\n      nodes:\n        - id: look\n          include: step-a\n          with: { input: \"prev $LOOP_PREV.check.output.why diff $collect.output\" }\n        - id: check\n          script: check\n          depends_on: [look]\n  - id: after\n    script: after\n    depends_on: [rounds]\n";
test("繰り返し: 中の箱に全部の回を並べ、回の区切りを入れ、文と出力はその回の値で組み直す", async () => {
  put("arsenal/weapons/w.yaml", LOOPED);
  const verdict = (n: number) => JSON.stringify({ why: `w${n}` });
  const answerOf = (n: number) => ({ findings: [{ problem: `p${n}` }] });
  const roundNodes = (n: number) => [
    { nodeId: "rounds.look__assemble", output: { text: ASSEMBLED } },
    { nodeId: "rounds.look__run", output: { text: JSON.stringify(answerOf(n)) } },
    { nodeId: "rounds.check", output: { text: verdict(n) } },
  ];
  const looped = run({
    inputs: {},
    nodes: [{ nodeId: "collect", output: { text: "D" } }, { nodeId: "rounds", output: { text: verdict(2) } }, ...roundNodes(2), { nodeId: "after", output: { text: "A" } }],
    rounds: [1, 2].map((n) => ({ path: [{ group: "rounds", iteration: n }], nodes: roundNodes(n) })),
  });
  // 回 n の行。s は、その回の始まりの秒。名前と回は、境目（readRows）がそろえた後の形（そろえ方は、下の境目のテスト）
  const pass = (n: number, s: number): Line[] => {
    const loop = [{ group: "rounds", iteration: n }];
    return [
      { type: "node_start", ts: at(s), step: "rounds.look__assemble", loop },
      { type: "exec_output", ts: at(s), step: "rounds.look__assemble", loop },
      { type: "node_complete", ts: at(s), step: "rounds.look__assemble", loop },
      { type: "node_start", ts: at(s), step: "rounds.look__run", loop },
      { ...event(s + 1, "rounds.look__run", { type: "tool_call", toolCallId: `so${n}`, name: "StructuredOutput", rawInput: answerOf(n) }), loop },
      { type: "node_complete", ts: at(s + 1), step: "rounds.look__run", loop },
      { type: "node_start", ts: at(s + 2), step: "rounds.check", loop },
      { type: "exec_output", ts: at(s + 2), step: "rounds.check", loop },
      { type: "node_complete", ts: at(s + 2), step: "rounds.check", loop },
      { type: "exec_output", ts: at(s + 2), step: `rounds-iteration-${n}`, until: { group: "rounds", iteration: n, exit_code: n === 2 ? 0 : 1 } },
    ];
  };
  const tl = await play(
    looped,
    lines([
      { type: "workflow_start", ts: at(0) },
      { type: "node_start", ts: at(0), step: "collect" },
      { type: "node_complete", ts: at(0), step: "collect" },
      { type: "node_start", ts: at(1), step: "rounds" },
      ...pass(1, 1),
      ...pass(2, 4),
      { type: "node_complete", ts: at(6), step: "rounds" },
      { type: "node_start", ts: at(7), step: "after" },
      { type: "node_complete", ts: at(7), step: "after" },
      { type: "workflow_complete", ts: at(7), cost_usd: 0.1 },
    ]),
  );
  // 枠をまたぐ線は、枠の中の入口と出口の箱につなぐ
  expect(tl.steps.map(({ id, deps, state }) => ({ id, deps, state }))).toEqual([
    { id: "collect", deps: [], state: "done" },
    { id: "rounds/look", deps: ["collect"], state: "done" },
    { id: "rounds/check", deps: ["rounds/look"], state: "done" },
    { id: "after", deps: ["rounds/check"], state: "done" },
  ]);
  const [, look, check] = tl.steps;
  // 箱は、最初の回で動き出してから、最後の回で済むまで動いている
  expect([look, check].map((step) => (step !== undefined && "to" in step ? [step.from, step.to] : []))).toEqual([
    [1000, 5000],
    [3000, 6000],
  ]);
  // 前の回を指す記号は、1 回めは空の字、2 回めは前の回の値。外の段を指す記号は、外の段の出力。どの回の答えも、その回の出力と同じなので使った物
  const prompts = (look?.items ?? []).flatMap((item) => (item.k === "prompt" ? [item.parts.filter((part) => "ref" in part)] : []));
  expect(prompts).toEqual([
    [
      { ref: "$assemble.output.prompt", text: "do B" },
      { ref: "$LOOP_PREV.check.output.why", text: "" },
      { ref: "$collect.output", text: "D" },
    ],
    [
      { ref: "$assemble.output.prompt", text: "do B" },
      { ref: "$LOOP_PREV.check.output.why", text: "w1" },
      { ref: "$collect.output", text: "D" },
    ],
  ]);
  expect((look?.items ?? []).filter((item) => ["iteration", "round", "answer"].includes(item.k))).toEqual([
    { t: 1000, k: "iteration", loop: "rounds", n: 1 },
    { t: 2000, k: "answer", value: answerOf(1), used: true, rounds: [1] },
    { t: 4000, k: "iteration", loop: "rounds", n: 2 },
    { t: 5000, k: "answer", value: answerOf(2), used: true, rounds: [2] },
  ]);
  // 抜ける条件の確かめは、繰り返しの最後の中の箱に並べる
  expect((check?.items ?? []).filter((item) => item.k !== "wait")).toEqual([
    { t: 3000, k: "iteration", loop: "rounds", n: 1 },
    { t: 3000, k: "out", value: { why: "w1" }, rounds: [1] },
    { t: 3000, k: "until", loop: "rounds", n: 1, exit: 1 },
    { t: 6000, k: "iteration", loop: "rounds", n: 2 },
    { t: 6000, k: "out", value: { why: "w2" }, rounds: [2] },
    { t: 6000, k: "until", loop: "rounds", n: 2, exit: 0 },
  ]);
});

test("繰り返し: 2 回めからの飛ばしは区切りと訳だけを並べ、回の上限などの繰り返しの失敗は最後の中の箱に書く", async () => {
  put("arsenal/weapons/w.yaml", LOOPED);
  const loop = (n: number) => [{ group: "rounds", iteration: n }];
  const tl = await play(
    run({ status: "failed", inputs: {}, nodes: [], rounds: [] }),
    lines([
      { type: "workflow_start", ts: at(0) },
      { type: "node_start", ts: at(1), step: "rounds.check", loop: loop(1) },
      { type: "node_complete", ts: at(2), step: "rounds.check", loop: loop(1) },
      { type: "node_skipped", ts: at(3), step: "rounds.check", loop: loop(2), cause: { reason: "when" } },
      { type: "node_error", ts: at(4), step: "rounds", error: "max_iterations" },
    ]),
  );
  const check = tl.steps.find((step) => step.id === "rounds/check");
  expect(check?.state).toBe("failed");
  expect((check?.items ?? []).filter((item) => item.k !== "out")).toEqual([
    { t: 1000, k: "iteration", loop: "rounds", n: 1 },
    { t: 3000, k: "iteration", loop: "rounds", n: 2 },
    { t: 3000, k: "skipped", cause: { reason: "when" } },
    { t: 4000, k: "error", node: "rounds", error: "max_iterations" },
  ]);
});

// 止める所。定義を変える物（define）は、一時のリポジトリの YAML を書き換える。
const STOPS: { name: string; define?: () => void; rows: Line[]; status?: Run["status"]; error: string }[] = [
  { name: "今の定義に無いノードの記録", rows: [{ type: "node_start", ts: at(0), step: "gone" }], error: "node gone, which the current definition (arsenal/weapons/w.yaml) does not have" },
  {
    name: "fan-out の中の記録（どちらで fanOut になるかは、下の境目のテスト）",
    rows: [{ type: "node_start", ts: at(0), step: "collect", fanOut: true }],
    error: "node collect ran in a fan-out",
  },
  {
    name: "ほかのワークフローを呼ぶノード",
    define: () => {
      put("arsenal/weapons/w.yaml", "name: w\nnodes:\n  - id: call\n    workflow: other\n");
      put("arsenal/weapons/other.yaml", "name: other\nnodes:\n  - id: only\n    script: only\n");
    },
    rows: [],
    error: "w: node call calls another workflow",
  },
  {
    name: "済んだ実行の記録に無い、定義のノード",
    define: () => put("arsenal/weapons/w.yaml", `${readFileSync(join(repo, "arsenal/weapons/w.yaml"), "utf8")}  - id: added\n    script: added\n`),
    rows: rows([]),
    error: "the current definition (arsenal/weapons/w.yaml) has node added, which the run's records do not name",
  },
  {
    name: "済んだ実行の記録に無い、取り込んだステップの中のノード",
    define: () => put("arsenal/components/step-a.yaml", `${readFileSync(join(repo, "arsenal/components/step-a.yaml"), "utf8")}  - id: later\n    depends_on: [run]\n    script: later\n`),
    rows: rows([]),
    error: "the current definition (arsenal/weapons/w.yaml) has node look__later, which the run's records do not name",
  },
];
for (const stop of STOPS)
  test(`黙って落とさずに止める: ${stop.name}`, async () => {
    stop.define?.();
    await expect(play(run(), lines(stop.rows))).rejects.toThrow(stop.error);
  });

test("Archon の出力は、境目で形を確かめて読み、違えば止める", () => {
  const changed = "Archon's output changed";
  const { inputs, nodes, ...rest } = { ...run(), id: "r" };
  // Archon の形: 出力は字の欄と、切れた印の欄
  const archon = nodes.map(({ output, ...node }) => ({ ...node, ...(output === undefined ? {} : { output: output.text, outputTruncated: output.truncated === true }) }));
  expect(readRun(JSON.stringify({ ...rest, nodes: archon, metadata: { inputs }, extra: 1 }))).toEqual({ ...run(), id: "r" }); // 実行に渡した入力は、metadata.inputs から平らにする
  expect(() => readRun("not json")).toThrow(changed);
  expect(() => readRun(JSON.stringify({ id: "r", workflow_name: "w", status: "completed", nodes: [{ id: "x" }] }))).toThrow(changed);
  expect(() => readRun(JSON.stringify({ id: "r", workflow_name: "w", status: "done", nodes: [] }))).toThrow(changed); // 文書に無い状態
  expect(readRun(JSON.stringify({ ...rest, nodes: [{ nodeId: "collect", output: "tail", outputTruncated: true }] })).nodes).toEqual([{ nodeId: "collect", output: { text: "tail", truncated: true } }]);
  // fan_out で呼んだノードの子の実行は、fanOutOutcome の slots から項目の順に読む（欄の名前は検証 49）
  const slots = [
    { index: 1, outcome: "completed", child_run_id: "c2" },
    { index: 0, outcome: "completed", child_run_id: "c1" },
  ];
  expect(readRun(JSON.stringify({ ...rest, nodes: [{ nodeId: "map", fanOutOutcome: { tally: {}, slots } }] })).nodes).toEqual([{ nodeId: "map", children: ["c1", "c2"] }]);
  // 子の実行の無い項目（始まらなかった項目）は、辿れないので止める
  const unstarted = [...slots, { index: 2, outcome: "not_started" }];
  expect(() => readRun(JSON.stringify({ ...rest, nodes: [{ nodeId: "map", fanOutOutcome: { tally: {}, slots: unstarted } }] }))).toThrow("item 2 of a fan-out has no child run (outcome not_started)");
  expect(() => readRun(JSON.stringify({ ...rest, nodes: [{ nodeId: "map", fanOutOutcome: { tally: {} } }] }))).toThrow(changed);
  const raw = (list: Row[]) => list.map(({ loop: _, fanOut: __, ...row }) => JSON.stringify({ ...row, seq: 0 }));
  const text = raw(rows([]));
  expect(readRows(text.join("\n"))).toEqual(rows([]));
  // 繰り返しの中の行は、回を読み、名前を <繰り返しの id>.<ノード> にそろえる。fan-out の中の行は fanOut にする（空の並びは、外の行）
  const inner = (step: string, invocation: unknown) => readRows(raw(rows([{ type: "node_start", ts: at(2), step, execution: { invocation } } as Line])).join("\n"))[8];
  expect(inner("x", { loopPath: [{ groupId: "g", iteration: 2 }] })).toMatchObject({ step: "g.x", loop: [{ group: "g", iteration: 2 }], fanOut: false });
  expect([inner("x", { fanOutPath: [{ index: 0 }] })?.fanOut, inner("x", { loopPath: [], fanOutPath: [] })?.fanOut]).toEqual([true, false]);
  expect(() => inner("x", { loopPath: [{ group: "g" }] })).toThrow(changed);
  // AI のノードの会話の始まり方は、execution.binding.sessionOrigin から読む
  expect(readRows(raw(rows([{ type: "node_start", ts: at(2), step: "look__run", execution: { binding: { sessionOrigin: "resumed" } } } as Line])).join("\n"))[8]?.origin).toBe("resumed");
  // 始まりの行の無い記録は読まない（空の記録を、済んだ実行に見せない。再生の始まりの時刻は、この行から引く）
  expect(() => readRows("")).toThrow(changed);
  expect(() => readRows(text.slice(1).join("\n"))).toThrow(changed);
  expect(() => readRows(`${text[0]}\n{"type":"node_start"}`)).toThrow(changed);
  // 行の欄の読み替え: 失敗の訳、飛ばした訳、AI のツールの出来事。知らない種類の行は other。文書に無い会話の始まり方は止める
  const one = (line: Record<string, unknown>) => readRows(`${text[0]}\n${JSON.stringify({ ts: at(1), ...line })}`)[1];
  expect(one({ type: "node_error", step: "look__run", error: "boom" })).toEqual({ type: "node_error", ts: at(1), step: "look__run", error: "boom", loop: [], fanOut: false });
  expect(one({ type: "node_skipped", step: "look__run", cause: { reason: "when" } })?.cause).toEqual({ reason: "when" });
  expect(one({ type: "provider_event", step: "look__run", event: { type: "tool_call", toolCallId: "s1", name: "Skill", rawInput: { skill: "x", args: "y" } } })?.event).toEqual({
    k: "call",
    id: "s1",
    name: "Skill",
    raw: { skill: "x", args: "y" },
  });
  expect(one({ type: "gate_decision", step: "look__run" })?.type).toBe("other");
  expect(() => one({ type: "node_start", step: "look__run", execution: { binding: { sessionOrigin: "forked" } } })).toThrow(changed);
  // provider_event の行より前の形の記録（ステップの無い assistant と tool の行）は、ステップの出来事を引けないので止める
  expect(() => one({ type: "assistant", content: "hi" })).toThrow("before Archon wrote provider_event lines");
  // AI のツールの出来事: 読む種類で要る欄が無ければ止め、知らない種類と、読まない状態の物と、頼みの呼び出しから始まっていないサブタスクは通す
  expect(() => readEvent({ type: "tool_call", name: "Read", rawInput: {} })).toThrow(changed);
  expect(() => readEvent({ type: "subtask", status: "completed", parentToolCallId: "a1" })).toThrow(changed);
  expect(readEvent({ type: "warning", code: "c", message: "m" })).toEqual({ k: "warning", code: "c", message: "m" });
  for (const passed of [{ type: "heartbeat" }, { type: "tool_call_update", status: "completed" }, { type: "subtask", status: "started", taskId: "x" }]) expect(readEvent(passed)).toBeUndefined();
});

// ほかのワークフローを fan_out で呼ぶ: w が、子のワークフロー child を、collect の出力の項目ごとに呼ぶ。child の look は、子の実行の入力 item を読む（記録の形は検証 49）
const CALLING = "name: w\nnodes:\n  - id: collect\n    script: collect\n  - id: map\n    workflow: child\n    depends_on: [collect]\n    fan_out: { items: $collect.output, as: item }\n";
const CHILD = 'name: child\ninputs: { item: {} }\nnodes:\n  - id: look\n    include: step-a\n    with: { input: "item $INPUTS.item" }\n';
const childRun = (item: string): Run => ({
  workflow_name: "child",
  status: "completed",
  inputs: { item },
  nodes: [
    { nodeId: "look__assemble", output: { text: ASSEMBLED } },
    { nodeId: "look__run", output: { text: JSON.stringify(ANSWER) } },
  ],
  rounds: [],
});
const childRows = (s: number): Row[] =>
  lines([
    { type: "workflow_start", ts: at(s) },
    { type: "node_start", ts: at(s), step: "look__assemble" },
    { type: "node_complete", ts: at(s), step: "look__assemble" },
    { type: "node_start", ts: at(s + 1), step: "look__run" },
    { type: "node_complete", ts: at(s + 2), step: "look__run" },
    { type: "workflow_complete", ts: at(s + 2), cost_usd: 0.25 },
  ]);
const callingRows = (end: number): Row[] =>
  lines([
    { type: "workflow_start", ts: at(0) },
    { type: "node_start", ts: at(0), step: "collect" },
    { type: "node_complete", ts: at(1), step: "collect" },
    { type: "node_start", ts: at(1), step: "map" },
    { type: "node_complete", ts: at(end), step: "map" },
    { type: "workflow_complete", ts: at(end), cost_usd: 0.5 },
  ]);
test("fan_out で呼んだワークフロー: 枠の中の箱に、子の実行の 1 つずつを枠の回として並べ、区切りに子の実行の ID を添え、文は子の実行の入力で組み直す", async () => {
  put("arsenal/weapons/w.yaml", CALLING);
  put("arsenal/weapons/child.yaml", CHILD);
  const parent: Run = {
    workflow_name: "w",
    status: "completed",
    inputs: {},
    nodes: [
      { nodeId: "collect", output: { text: '["a","b"]' } },
      { nodeId: "map", children: ["c1", "c2"] },
    ],
    rounds: [],
  };
  const calls = new Map([
    [
      "map",
      [
        { id: "c1", run: childRun("a"), rows: childRows(2) },
        { id: "c2", run: childRun("b"), rows: childRows(5) },
      ],
    ],
  ]);
  const tl = timeline(await build(repo, "w"), parent, callingRows(8), calls);
  expect(tl).toMatchObject({ status: "completed", total: 8000, cost: 0.5 }); // 費用は親の合計（子の分を含む）。子の終わりの行は混ぜない
  const look = tl.steps.find((step) => step.id === "map/look");
  expect(look).toMatchObject({ state: "done", from: 2000, to: 7000, loop: "map" });
  expect(look?.items.filter((item) => item.k === "iteration")).toEqual([
    { t: 2000, k: "iteration", loop: "map", n: 1, run: "c1" },
    { t: 5000, k: "iteration", loop: "map", n: 2, run: "c2" },
  ]);
  const items = look?.items.flatMap((item) => (item.k === "prompt" ? item.parts.filter((p) => "ref" in p && p.ref === "$INPUTS.item") : []));
  expect(items).toEqual([
    { ref: "$INPUTS.item", text: "a" },
    { ref: "$INPUTS.item", text: "b" },
  ]);
});

test("fan_out で呼んだワークフロー: 子の実行が 1 つも無ければ（項目が空）、枠の中の箱を飛ばしにする。子の実行が渡されない呼び出しは止める", async () => {
  put("arsenal/weapons/w.yaml", CALLING);
  put("arsenal/weapons/child.yaml", CHILD);
  const parent: Run = { workflow_name: "w", status: "completed", inputs: {}, nodes: [{ nodeId: "collect", output: { text: "[]" } }, { nodeId: "map" }], rounds: [] };
  const figure = await build(repo, "w");
  const tl = timeline(figure, parent, callingRows(2), new Map([["map", []]]));
  expect(tl.steps.find((step) => step.id === "map/look")).toMatchObject({ state: "skipped", from: 2000 });
  expect(() => timeline(figure, parent, callingRows(2))).toThrow("w: node map calls another workflow whose child runs the replay was not given");
});

// 記録から、札と届いた数の決め方（template/state.ts の deliveries）まで通して見る。子の実行 2 つが並んで動き、それぞれの中の繰り返しが 2 回ずつ回る（issue #253）
test("呼んだワークフローの中の繰り返しの出力は、子の実行ごとに、その最後の回の物だけが、同じ子の実行の後のステップへ渡る", async () => {
  put("arsenal/weapons/w.yaml", CALLING);
  put(
    "arsenal/weapons/child.yaml",
    "name: child\ninputs: { item: {} }\nnodes:\n  - id: again\n    loop_group:\n      max_iterations: 2\n      until_bash: 'true'\n      nodes:\n        - id: check\n          script: check\n  - id: model\n    script: model\n    depends_on: [again]\n",
  );
  const loop = (n: number) => [{ group: "again", iteration: n }];
  // 子の実行 1 つ。繰り返しの 2 回の出力の時刻（秒）を渡す
  const child = (id: string, times: [number, number]) => ({
    id,
    run: {
      workflow_name: "child",
      status: "completed",
      inputs: { item: id },
      nodes: [],
      rounds: [1, 2].map((n) => ({ path: loop(n), nodes: [{ nodeId: "again.check", output: { text: `${id}-${n}` } }] })),
    } satisfies Run,
    rows: lines([{ type: "workflow_start", ts: at(1) }, ...times.map((s, i): Line => ({ type: "exec_output", ts: at(s), step: "again.check", loop: loop(i + 1) }))]),
  });
  const parent: Run = { workflow_name: "w", status: "running", inputs: {}, nodes: [], rounds: [] };
  const tl = timeline(await build(repo, "w"), parent, callingRows(8), new Map([["map", [child("c1", [2, 4]), child("c2", [3, 5])]]]));
  const player = new Player(tl.steps, tl.total);
  const [check, model] = ["map/again/check", "map/model"].map((id) => player.find(id));
  if (!check || !model) throw new Error("the figure has no such steps");
  expect(player.receivers(check)).toEqual([model]);
  const sent = deliveries(check, model);
  expect(sent).toMatchObject([
    { t: 4000, text: "c1-2", rounds: [1, 2] },
    { t: 5000, text: "c2-2", rounds: [2, 2] },
  ]);
  // 会話の列の渡した先の字も、渡った 2 つにだけ付く
  expect(check.items.filter((it) => player.handedTo(check, it).length > 0)).toEqual(sent);
  // 再生で出る出来事と同じ物なので、札が出る
  const { arrived } = player.seek(player.paced.VT, true);
  expect(sent.every((it) => arrived.some((a) => a.it === it))).toBe(true);
});

// w が middle を呼び、middle が child を項目ごとに呼ぶ。w から見ると、child は枠の中の枠（mid/map）になる
test("呼んだワークフローがさらに呼んだワークフロー: 内の枠の箱に、孫の実行を枠の回として並べ、文は孫の実行の入力で組み直す。孫の実行が渡されなければ止め、外の枠が飛ばされていれば内の箱も飛ばしにする", async () => {
  put("arsenal/weapons/w.yaml", "name: w\nnodes:\n  - id: mid\n    workflow: middle\n");
  put("arsenal/weapons/middle.yaml", CALLING.replace("name: w", "name: middle"));
  put("arsenal/weapons/child.yaml", CHILD);
  const parent: Run = { workflow_name: "w", status: "completed", inputs: {}, nodes: [{ nodeId: "mid" }], rounds: [] };
  const middle: Run = {
    workflow_name: "middle",
    status: "completed",
    inputs: { item: "not this" },
    nodes: [
      { nodeId: "collect", output: { text: '["a","b"]' } },
      { nodeId: "map", children: ["c1", "c2"] },
    ],
    rounds: [],
  };
  const grand = new Map([
    [
      "map",
      [
        { id: "c1", run: childRun("a"), rows: childRows(2) },
        { id: "c2", run: childRun("b"), rows: childRows(5) },
      ],
    ],
  ]);
  const rows = (type: "node_complete" | "node_skipped") =>
    lines([
      { type: "workflow_start", ts: at(0) },
      { type, ts: at(9), step: "mid" },
      { type: "workflow_complete", ts: at(9), cost_usd: 0.5 },
    ]);
  const figure = await build(repo, "w");
  const tl = timeline(figure, parent, rows("node_complete"), new Map([["mid", [{ id: "m", run: middle, rows: callingRows(8), calls: grand }]]]));
  const look = tl.steps.find((step) => step.id === "mid/map/look");
  expect(look).toMatchObject({ state: "done", from: 2000, to: 7000, loop: "mid/map" });
  expect(look?.items.filter((item) => item.k === "iteration")).toEqual([
    { t: 2000, k: "iteration", loop: "mid 1 / map", n: 1, run: "c1" },
    { t: 5000, k: "iteration", loop: "mid 1 / map", n: 2, run: "c2" },
  ]);
  const given = look?.items.flatMap((item) => (item.k === "prompt" ? item.parts.filter((p) => "ref" in p && p.ref === "$INPUTS.item") : []));
  expect(given).toEqual([
    { ref: "$INPUTS.item", text: "a" },
    { ref: "$INPUTS.item", text: "b" },
  ]);
  expect(() => timeline(figure, parent, rows("node_complete"), new Map([["mid", [{ id: "m", run: middle, rows: callingRows(8) }]]]))).toThrow(
    "w: node mid/map calls another workflow whose child runs the replay was not given",
  );
  expect(timeline(figure, parent, rows("node_skipped"), new Map([["mid", []]])).steps.find((step) => step.id === "mid/map/look")).toMatchObject({ state: "skipped" });
});

// 繰り返しの中の繰り返し: 外の繰り返し fields の回ごとに pick が分野を選び、内の繰り返し refute の中で look が、その分野と、内の前の回の check を読む（記録の形は検証 47）
const NESTED =
  "name: w\nnodes:\n  - id: fields\n    loop_group:\n      max_iterations: 2\n      until_bash: 'true'\n      nodes:\n        - id: pick\n          script: pick\n        - id: refute\n          depends_on: [pick]\n          loop_group:\n            max_iterations: 2\n            until_bash: 'true'\n            nodes:\n              - id: look\n                include: step-a\n                with: { input: \"field $pick.output prev $LOOP_PREV.check.output.why\" }\n              - id: check\n                script: check\n                depends_on: [look]\n";
test("枠の中の枠の依存: 線の入る箱に、外の枠へ入る線の元を足さず、枠の中の枠が入口か出口でも、その中の箱までたどる", async () => {
  // 中の段は、外の段を depends_on に書かない。inner は、繰り返しだけを持つ（枠の入口も出口も、その中の枠）
  const loop = (id: string, script: string, more = "") =>
    `  - id: ${id}\n${more}    loop_group:\n      until_bash: "true"\n      max_iterations: 2\n      nodes:\n        - id: ${script}\n          script: ${script}\n`;
  put(
    "arsenal/weapons/w.yaml",
    "name: w\nnodes:\n  - id: collect\n    script: collect\n  - id: call\n    workflow: child\n    depends_on: [collect]\n  - id: after\n    script: after\n    depends_on: [call]\n",
  );
  put(
    "arsenal/weapons/child.yaml",
    `name: child\nreturns: only\nnodes:\n  - id: first\n    script: first\n${loop("rounds", "try", "    depends_on: [first]\n")}  - id: last\n    script: last\n    depends_on: [rounds]\n  - id: only\n    workflow: inner\n    depends_on: [last]\n`,
  );
  put("arsenal/weapons/inner.yaml", `name: inner\nreturns: again\nnodes:\n${loop("again", "step")}`);
  const none = new Map([["call", []]]);
  const { steps } = timeline(await build(repo, "w"), { workflow_name: "w", status: "running", inputs: {}, nodes: [], rounds: [] }, lines([{ type: "workflow_start", ts: at(0) }]), none);
  expect(Object.fromEntries(steps.map((step) => [step.id, step.deps]))).toEqual({
    collect: [],
    "call/first": ["collect"],
    "call/rounds/try": ["call/first"],
    "call/last": ["call/rounds/try"],
    "call/only/again/step": ["call/last"],
    after: ["call/only/again/step"],
  });
});

test("繰り返しの中の繰り返し: 回の道ごとに、文と出力をその回の値で組み直し、前の回を指す記号は内の繰り返しの前の回で、外の回が替わると空に戻る", async () => {
  put("arsenal/weapons/w.yaml", NESTED);
  const verdict = (f: number, r: number) => JSON.stringify({ why: `w${f}-${r}` });
  const answerOf = (f: number, r: number) => ({ findings: [{ problem: `p${f}-${r}` }] });
  const inner = (f: number, r: number) => [
    { nodeId: "fields.refute.look__assemble", output: { text: ASSEMBLED } },
    { nodeId: "fields.refute.look__run", output: { text: JSON.stringify(answerOf(f, r)) } },
    { nodeId: "fields.refute.check", output: { text: verdict(f, r) } },
  ];
  const path = (f: number, r?: number) => [{ group: "fields", iteration: f }, ...(r === undefined ? [] : [{ group: "refute", iteration: r }])];
  const nested = run({
    inputs: {},
    // 実行の要約の nodes は、最後の回の物だけ
    nodes: [{ nodeId: "fields", output: { text: "" } }, { nodeId: "fields.pick", output: { text: "F2" } }, ...inner(2, 2)],
    rounds: [1, 2].flatMap((f) => [{ path: path(f), nodes: [{ nodeId: "fields.pick", output: { text: `F${f}` } }] }, ...[1, 2].map((r) => ({ path: path(f, r), nodes: inner(f, r) }))]),
  });
  // 外の回 f の行。s は、その回の始まりの秒。名前と回は、境目（readRows）がそろえた後の形
  const field = (f: number, s: number): Line[] => {
    const turn = (r: number, t: number): Line[] => {
      const loop = path(f, r);
      return [
        { type: "node_start", ts: at(t), step: "fields.refute.look__assemble", loop },
        { type: "node_complete", ts: at(t), step: "fields.refute.look__assemble", loop },
        { type: "node_start", ts: at(t), step: "fields.refute.look__run", loop },
        { ...event(t, "fields.refute.look__run", { type: "tool_call", toolCallId: `so${f}${r}`, name: "StructuredOutput", rawInput: answerOf(f, r) }), loop },
        { type: "node_complete", ts: at(t), step: "fields.refute.look__run", loop },
        { type: "node_start", ts: at(t + 1), step: "fields.refute.check", loop },
        { type: "exec_output", ts: at(t + 1), step: "fields.refute.check", loop },
        { type: "node_complete", ts: at(t + 1), step: "fields.refute.check", loop },
        { type: "exec_output", ts: at(t + 1), step: `refute-iteration-${r}`, loop: path(f), until: { group: "refute", iteration: r, exit_code: r === 2 ? 0 : 1 } },
      ];
    };
    return [
      { type: "node_start", ts: at(s), step: "fields.pick", loop: path(f) },
      { type: "node_complete", ts: at(s), step: "fields.pick", loop: path(f) },
      { type: "node_start", ts: at(s), step: "fields.refute", loop: path(f) },
      ...turn(1, s + 1),
      ...turn(2, s + 3),
      { type: "node_complete", ts: at(s + 4), step: "fields.refute", loop: path(f) },
      { type: "exec_output", ts: at(s + 4), step: `fields-iteration-${f}`, until: { group: "fields", iteration: f, exit_code: f === 2 ? 0 : 1 } },
    ];
  };
  const tl = await play(
    nested,
    lines([
      { type: "workflow_start", ts: at(0) },
      { type: "node_start", ts: at(0), step: "fields" },
      ...field(1, 0),
      ...field(2, 10),
      { type: "node_complete", ts: at(14), step: "fields" },
      { type: "workflow_complete", ts: at(14), cost_usd: 0.1 },
    ]),
  );
  expect(tl.steps.map(({ id, loop, state }) => ({ id, loop, state }))).toEqual([
    { id: "fields/pick", loop: "fields", state: "done" },
    { id: "fields/refute/look", loop: "fields/refute", state: "done" },
    { id: "fields/refute/check", loop: "fields/refute", state: "done" },
  ]);
  const [, look, check] = tl.steps;
  // 2 つ目の分野の内の回は、その分野の pick の出力を読み、内の 1 回めの前の回を指す記号は空に戻る（前の分野の最後の回を読まない）
  const prompts = (look?.items ?? []).flatMap((item) => (item.k === "prompt" ? [item.parts.filter((part) => "ref" in part && part.ref !== "$assemble.output.prompt")] : []));
  expect(prompts).toEqual(
    [1, 2].flatMap((f) => [
      [
        { ref: "$pick.output", text: `F${f}` },
        { ref: "$LOOP_PREV.check.output.why", text: "" },
      ],
      [
        { ref: "$pick.output", text: `F${f}` },
        { ref: "$LOOP_PREV.check.output.why", text: `w${f}-1` },
      ],
    ]),
  );
  // 回の区切りは、外の回が替わったときも入れ、外の繰り返しの回を名札に付ける。どの回の答えも、その回の出力と同じなので使った物
  expect(
    (look?.items ?? []).filter((item) => ["iteration", "answer"].includes(item.k)).map((item) => (item.k === "iteration" ? `${item.loop} ${item.n}` : item.k === "answer" ? `${item.used}` : "")),
  ).toEqual(["fields 1 / refute 1", "true", "fields 1 / refute 2", "true", "fields 2 / refute 1", "true", "fields 2 / refute 2", "true"]);
  // 内の抜ける条件の確かめは内の最後の箱に、外の抜ける条件の確かめは、外の繰り返しの最後の箱（中の繰り返しの箱も数える）に並べる。出力は、どの回の物かを、外の繰り返しから順に持つ
  const checks = (check?.items ?? []).flatMap((item) => (item.k === "until" ? [`${item.loop} ${item.n} ${item.exit}`] : item.k === "out" ? [JSON.stringify(item)] : []));
  expect(checks.filter((x) => !x.startsWith("{"))).toEqual(["fields 1 / refute 1 1", "fields 1 / refute 2 0", "fields 1 1", "fields 2 / refute 1 1", "fields 2 / refute 2 0", "fields 2 0"]);
  expect(checks.filter((x) => x.startsWith("{")).map((x) => `${JSON.parse(x).value.why} ${JSON.parse(x).rounds}`)).toEqual(["w1-1 1,1", "w1-2 1,2", "w2-1 2,1", "w2-2 2,2"]);
});

test("繰り返しの中の繰り返しの記録は、境目で、行の名前を外の繰り返しから順にそろえ、抜ける条件の確かめの行に外の回を付ける", () => {
  const text = rows([]).map(({ loop: _, fanOut: __, ...row }) => JSON.stringify({ ...row, seq: 0 }));
  const inner = {
    invocation: {
      loopPath: [
        { groupId: "f", iteration: 2 },
        { groupId: "r", iteration: 3 },
      ],
    },
  };
  const read = (list: Record<string, unknown>[]) => readRows([text[0], ...list.map((line) => JSON.stringify({ ts: at(3), ...line }))].join("\n")).slice(1);
  const looped = read([
    { type: "node_start", step: "x", execution: inner },
    { type: "provider_event", step: "f.r.x", event: { type: "heartbeat" } },
    // 外の繰り返しの、並んで動くノードの行が間に入っても、内の繰り返しの確かめの行は、内の行の回に結ぶ
    { type: "node_complete", step: "side", execution: { invocation: { loopPath: [{ groupId: "f", iteration: 2 }] } } },
    { type: "exec_output", step: "r-iteration-3", content: "<until_bash>", exit_code: 0 },
    { type: "node_complete", step: "r", execution: { invocation: { loopPath: [{ groupId: "f", iteration: 2 }] } } },
    { type: "exec_output", step: "f-iteration-2", content: "<until_bash>", exit_code: 1 },
  ]);
  const f2 = { group: "f", iteration: 2 };
  expect(looped.map(({ step, loop, until }) => ({ step, loop, until }))).toEqual([
    { step: "f.r.x", loop: [f2, { group: "r", iteration: 3 }], until: undefined },
    { step: "f.r.x", loop: [f2, { group: "r", iteration: 3 }], until: undefined },
    { step: "f.side", loop: [f2], until: undefined },
    { step: "r-iteration-3", loop: [f2], until: { group: "r", iteration: 3, exit_code: 0 } },
    { step: "f.r", loop: [f2], until: undefined },
    { step: "f-iteration-2", loop: [], until: { group: "f", iteration: 2, exit_code: 1 } },
  ]);
  // 前の行の回の道に、その繰り返しが無い確かめの行は、どの回の物か分からないので止める
  expect(() => read([{ type: "exec_output", step: "q-iteration-1", content: "<until_bash>" }])).toThrow("follows no line inside that loop");
});

test("繰り返しの記録は、境目で回の出力と、行の名前と回をそろえて読む", () => {
  const changed = "Archon's output changed";
  const { inputs: _, nodes: __, ...rest } = { ...run(), id: "r" };
  // 繰り返しの回ごとの出力（loop_rounds）は、回の道と、回のノードの出力にする。繰り返しに入らなかった実行には無い
  const round = { loop_group_path: [{ groupId: "g", iteration: 1 }], nodes: [{ node_id: "g.x", state: "completed", output: "o", output_truncated: true }] };
  expect(readRun(JSON.stringify({ ...rest, nodes: [], loop_rounds: [round] })).rounds).toEqual([
    { path: [{ group: "g", iteration: 1 }], nodes: [{ nodeId: "g.x", output: { text: "o", truncated: true } }] },
  ]);
  expect(() => readRun(JSON.stringify({ ...rest, nodes: [], loop_rounds: [{ ...round, loop_group_path: [{ groupId: "g" }] }] }))).toThrow(changed);
  const text = rows([]).map(({ loop: _, fanOut: __, ...row }) => JSON.stringify({ ...row, seq: 0 }));
  // execution の無い行（exec_output と provider_event。名前の形は検証 35）は、同じノードの前に回を持った行の回を使い、繰り返しの外で動いた同じ名前のノードの行には使わない
  const g2 = { invocation: { loopPath: [{ groupId: "g", iteration: 2 }] } };
  const outside = { invocation: { loopPath: [] } };
  const looped = readRows(
    [
      text[0],
      ...[
        { type: "node_start", step: "x", execution: g2 },
        { type: "exec_output", step: "x" },
        { type: "provider_event", step: "g.x", event: { type: "heartbeat" } },
        { type: "exec_output", step: "g-iteration-2", content: "<until_bash>", exit_code: 1 },
        { type: "node_start", step: "x", execution: outside },
        { type: "exec_output", step: "x" },
      ].map((line) => JSON.stringify({ ts: at(3), ...line })),
    ].join("\n"),
  ).slice(1);
  expect(looped.map(({ step, loop, until }) => ({ step, loop, until }))).toEqual([
    { step: "g.x", loop: [{ group: "g", iteration: 2 }], until: undefined },
    { step: "g.x", loop: [{ group: "g", iteration: 2 }], until: undefined },
    { step: "g.x", loop: [{ group: "g", iteration: 2 }], until: undefined },
    { step: "g-iteration-2", loop: [], until: { group: "g", iteration: 2, exit_code: 1 } },
    { step: "x", loop: [], until: undefined },
    { step: "x", loop: [], until: undefined },
  ]);
});
