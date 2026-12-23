// 実行の再生の、Archon の出力を読む所。Archon の版が変わって、読む物の形が変わったら、直すのはここだけにする（方式設計書の「実行の再生」と、docs/replacing.md の版を上げる手順）。
// 読む物は 3 つ: 実行の要約（archon workflow get <run-id> --json --verbose。ノードごとの出力の全文と、切れたかの印。繰り返しに入った実行は、回ごとのノードの出力も）と、
// 実行の記録（archon workflow logs <run-id>。JSON の行。ノードの始まりと終わり、AI の発言、ツール、サブエージェント）。
// 実行の一覧（archon workflow runs --json。親の要約に ID が出ない子の実行を引く。無ければ止める条件は readSubRuns）。
// どれも、ここ（readRun、readRows とその中の readEvent、readSubRuns）で 1 回だけ読み、読む欄の形を確かめた型（Run、Row）にする。形が違えば、Archon の出力が変わったとして止める（開発ルールの参考資料 8）。
// 行の種類の名前と、型の欄の名前は、固定した版の Archon の物のまま（繰り返しの道の groupId だけは group にし、繰り返しの中のノードの名前は readRows でそろえる）。Archon が名前を替えたら、ここで今の名前に読み替え、出来事の並びを組む所（timeline.ts）は直さない。
// 止めるときは、英語の文で Stop を投げる（再生を使う人の画面に出る）。
// 入れた日: 2026-12-10（2026-12-11 に timeline.ts から分けた）
// 外す条件: replay.ts の頭と同じ。
import { isObj, parse } from "../common/json";
import { Stop } from "../common/stop";

// 実行の要約（workflow get --json --verbose）のうち、読む所。inputs は、実行に渡した入力（metadata.inputs。文書に無い欄で、版を上げたら確かめ直す。検証記録の検証 31）。
// status は、実行の状態（Archon の文書 reference/cli.md の workflow status に書かれた 6 つ）。
const STATUSES = ["pending", "running", "paused", "completed", "failed", "cancelled"] as const;
// rounds は、繰り返しの回ごとの、その回のノードの出力（loop_rounds。Archon の文書 reference/cli.md の workflow get）。nodes は、繰り返しの中のノードを、最後の回の物だけ持つ。
export type Run = { workflow_name: string; status: (typeof STATUSES)[number]; inputs?: Record<string, unknown>; nodes: RunNode[]; rounds: Round[] };
// output は、ノードの出力の全文と、記録の側で切れたか（Archon の印 outputTruncated）。出力の無いノードは持たない。
// children は、ほかのワークフローを fan_out で呼んだノードの、子の実行の ID（項目の順）。子の実行の無い項目（始まらなかった項目）があれば、辿れないので止める。実行の要約の nodes の fanOutOutcome の slots の child_run_id（Archon の文書 reference/cli.md の workflow get。欄の名前は検証 49）。それ以外のノードは持たない。
export type RunNode = { nodeId: string; output?: { text: string; truncated?: true }; children?: string[] };
// 繰り返しの回 1 つ。path は、外の繰り返しから順の、繰り返しの id と、何回めか（1 から）。nodes は、その回に動いたノード（名前は、外の繰り返しから順の <繰り返しの id> を . でつないだ後に <ノード>）。
export type Round = { path: Loop[]; nodes: RunNode[] };
export type Loop = { group: string; iteration: number };
// 実行の記録の 1 行のうち、読む所。event は、AI のツール（プロバイダー）の出来事のうち、読む物（Event）。
// step は、行のノードの名前。繰り返しの中のノードは、実行の要約と同じ、外の繰り返しから順の <繰り返しの id>.<ノード> にそろえる（下の readRows）。
// loop は、繰り返しの中の行の、外の繰り返しから順の、繰り返しと回（execution.invocation の loopPath。execution の無い行は、下の readRows が補う）。繰り返しの外の行は、空。
// until は、繰り返しの抜ける条件（until_bash）を、その回の後に確かめた行の、繰り返しと回（exit_code に終了コード）。group は、その繰り返しの id で、loop は、その外の繰り返しの回（下の readRows）。
// fanOut は、fan-out の中の行（execution.invocation の fanOutPath が空でない）。
// origin は、AI のノードの会話の始まり方（execution.binding.sessionOrigin。Archon の文書 reference/node-execution.md に書かれた 3 つ）。記録に無ければ省く。
// type は、読む種類の行の種類。ほかの種類の行は other にする（比べる字を書き誤ると、型で分かる）。
const TYPES = ["workflow_start", "workflow_complete", "workflow_error", "node_start", "node_complete", "node_error", "node_skipped", "exec_output", "provider_event"] as const;
const ORIGINS = ["fresh", "resumed", "resume-failed-cold"] as const;
export type Row = {
  type: (typeof TYPES)[number] | "other";
  ts: string;
  step?: string;
  error?: string;
  cause?: unknown;
  cost_usd?: number;
  loop: Loop[];
  until?: Loop & { exit_code?: number };
  fanOut: boolean;
  origin?: Origin;
  event?: Event;
};
// 1 行だけを読んだ形。loop は、行が execution を持たなければ undefined（回が、その行からは分からない）
type Read = Omit<Row, "loop"> & { loop?: Loop[] };
export type Origin = (typeof ORIGINS)[number];
const among = <T extends string>(list: readonly T[], x: unknown): x is T => list.includes(x as T);
// AI のツールの出来事のうち、読む物。Archon は、出来事を Archon の決めた種類（tool_call など）で渡す（Archon の文書 reference/cli.md の workflow logs。欄は、検証記録の検証 31 で確かめた物）。
// call はツールの呼び出し（raw は引数。名前と引数の欄は AI のツールの物のままなので、下の claude が読み替える）、failed はツールの失敗、said は発言、warning は注意、
// sub はサブエージェント（id は、頼んだ呼び出しの id。running の last は、サブエージェントが直前に呼んだツールの名前で、記録に無いこともある）。
export type Event =
  | { k: "call"; id: string; name: string; raw: Record<string, unknown> }
  | { k: "failed"; output: string }
  | { k: "said"; text: string }
  | { k: "warning"; code: string; message: string }
  | { k: "sub"; id: string; status: "started" }
  | { k: "sub"; id: string; status: "running"; last?: string }
  | { k: "sub"; id: string; status: "completed"; summary: string };

const changed = (what: string) => new Stop(`Archon's output changed (${what}); the replay cannot read it. Check that Archon is the version in ARCHON_VERSION`);
const json = (text: string, what: string): unknown => {
  const x = parse(text);
  if (x === undefined) throw changed(`${what} is not JSON`);
  return x;
};
// workflow get <run-id> --json --verbose。id は、短い ID で頼まれても、省かれていない実行の ID（一覧の parent_run_id と比べる）
export function readRun(text: string): Run & { id: string } {
  const x = json(text, "workflow get");
  if (!isObj(x) || typeof x.id !== "string" || typeof x.workflow_name !== "string" || !among(STATUSES, x.status) || !Array.isArray(x.nodes))
    throw changed("workflow get has no id, workflow_name, known status or nodes");
  const nodes = x.nodes.map((n): RunNode => ({ ...readNode(n, "nodeId", "outputTruncated", "a node of workflow get"), ...readChildren(n) }));
  const inputs = isObj(x.metadata) && isObj(x.metadata.inputs) ? x.metadata.inputs : undefined;
  return { id: x.id, workflow_name: x.workflow_name, status: x.status, ...(inputs === undefined ? {} : { inputs }), nodes, rounds: readRounds(x.loop_rounds) };
}
// workflow runs --json（実行の一覧）のうち、親の実行 parent から workflow を呼んだ子の実行の ID（始まった順）。fan_out の無い workflow: の段の子の実行は、親の要約に ID が無く、
// 子の行の parent_run_id で引く（Archon の文書 reference/workflow-language.md の「Cost roll-up」: the parent_run_id on the child row makes the run tree visible in archon workflow runs。欄の形は、issue #222 を閉じる PR の本文の実行で確かめた）。
// 段が動いたのに子の実行が一覧に無ければ、「飛ばした」と見せずに止める（黙って誤った再生を出した。issue #254）: 一覧が件数の上限（LISTED）まで埋まっていて漏れたかもしれないとき、段が済んでいるとき、
// 親に、いまの定義のどの段も呼ばないワークフロー（called に無い名前）の子があるとき（呼ぶ先の名前が実行の後で変わった）。
// どれでもなければ、始まったが済まなかった段で、子の実行を作る前に終わった（Archon は、子の実行を作る前に断る事がある）。
// 件数の上限は、記録が残る間（replay.ts の頭）の分が入る数にする。2026-12-23 に、1 台の全部のプロジェクトの 17 日分が 1,651 件だった。
export const LISTED = 5000;
export function readSubRuns(text: string, parent: { id: string; rows: Row[] }, frame: { id: string; workflow: string }, called: string[]): string[] {
  const x = json(text, "workflow runs");
  if (!isObj(x) || !Array.isArray(x.runs)) throw changed("workflow runs has no runs");
  const rows = x.runs.map((r) => {
    if (
      !isObj(r) ||
      typeof r.id !== "string" ||
      typeof r.workflow_name !== "string" ||
      typeof r.started_at !== "string" ||
      (r.parent_run_id !== null && r.parent_run_id !== undefined && typeof r.parent_run_id !== "string")
    )
      throw changed("a run of workflow runs has no id, workflow_name or started_at, or a parent_run_id that is not text");
    return { id: r.id, workflow: r.workflow_name, started: r.started_at, parent: r.parent_run_id };
  });
  const own = rows.filter((r) => r.parent === parent.id);
  const children = own
    .filter((r) => r.workflow === frame.workflow)
    .sort((a, b) => a.started.localeCompare(b.started))
    .map((r) => r.id);
  const did = (type: Row["type"]) => parent.rows.some((row) => row.step === frame.id && row.type === type);
  if (children.length > 0 || !(did("node_start") || did("node_complete"))) return children;
  const missing = `node ${frame.id} of run ${parent.id} ran, but Archon lists no child run of ${frame.workflow} for it`;
  if (rows.length >= LISTED) throw new Stop(`${missing}; the listing is full (${LISTED} runs), so the child run may be older than the runs listed`);
  if (did("node_complete") || own.some((r) => !called.includes(r.workflow))) throw new Stop(`${missing}; the workflow that the node calls probably changed after the run`);
  return children;
}
// ノード 1 つの名前と出力。欄の名前は、実行の要約の nodes（nodeId、outputTruncated）と、回ごとのノード（node_id、output_truncated）で違う。what は、止める文に出す、どこの物か
function readNode(n: unknown, id: string, truncated: string, what: string): RunNode {
  if (!isObj(n) || typeof n[id] !== "string" || (n.output !== undefined && typeof n.output !== "string")) throw changed(`${what} has no ${id}, or an output that is not text`);
  return { nodeId: n[id], ...(typeof n.output === "string" ? { output: { text: n.output, ...(n[truncated] === true ? { truncated: true as const } : {}) } } : {}) };
}
// ノードの fanOutOutcome の、子の実行の ID（RunNode の children）。fanOutOutcome の無いノードは、何も返さない
function readChildren(n: unknown): Pick<RunNode, "children"> {
  const fan = isObj(n) ? n.fanOutOutcome : undefined;
  if (fan === undefined) return {};
  if (!isObj(fan) || !Array.isArray(fan.slots)) throw changed("fanOutOutcome of a node of workflow get has no slots");
  const slots = fan.slots.map((slot) => {
    if (!isObj(slot) || !Number.isInteger(slot.index) || (slot.child_run_id !== undefined && typeof slot.child_run_id !== "string"))
      throw changed("a slot of fanOutOutcome has no index, or a child_run_id that is not text");
    if (slot.child_run_id === undefined) throw new Stop(`item ${slot.index} of a fan-out has no child run (outcome ${String(slot.outcome)}); the replay cannot follow it`);
    return { index: slot.index as number, id: slot.child_run_id };
  });
  return { children: slots.sort((a, b) => a.index - b.index).map((slot) => slot.id) };
}
// 実行の要約の loop_rounds。繰り返しに入らなかった実行には無い（Archon の文書 reference/cli.md の workflow get）
function readRounds(x: unknown): Round[] {
  if (x === undefined) return [];
  if (!Array.isArray(x)) throw changed("loop_rounds of workflow get is not a list");
  return x.map((r): Round => {
    if (!isObj(r) || !Array.isArray(r.nodes)) throw changed("a round of workflow get has no nodes");
    const path = readLoops(r.loop_group_path, "a round of workflow get");
    if (path.length === 0) throw changed("a round of workflow get has no loop_group_path");
    return { path, nodes: r.nodes.map((n) => readNode(n, "node_id", "output_truncated", "a node of a round of workflow get")) };
  });
}
// 繰り返しと回の並び（loop_rounds の loop_group_path と、記録の行の loopPath。形は同じ）。無ければ空
function readLoops(x: unknown, what: string): Loop[] {
  if (x === undefined) return [];
  if (!Array.isArray(x)) throw changed(`${what} has a loop path that is not a list`);
  return x.map((frame) => {
    // 回は 1 から数える（Archon の文書 reference/cli.md の workflow get の loop_rounds）
    if (!isObj(frame) || typeof frame.groupId !== "string" || !Number.isInteger(frame.iteration) || (frame.iteration as number) < 1)
      throw changed(`${what} has a loop path without groupId or an iteration counted from 1`);
    return { group: frame.groupId, iteration: frame.iteration as number };
  });
}
// workflow logs <run-id>。行は足されることがあるので、知らない種類の行は読まずに通す（Archon の文書 reference/cli.md の workflow logs）。始まりの行の無い記録は、読めない。
// provider_event の行より前の形の記録（AI の出来事が、ステップの無い assistant と tool の行にある。同じ文書）は、ステップの出来事を引けないので止める。
export function readRows(text: string): Row[] {
  const rows = text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map(readRow);
  if (rows[0]?.type !== "workflow_start") throw changed("workflow logs does not begin with workflow_start");
  return inLoops(rows);
}
// 繰り返しの中のノードの行の、名前と回をそろえる。名前は、node_start などと exec_output の行では <ノード> だけ、provider_event の行では、外の繰り返しから順の <繰り返しの id>.<ノード> で、
// 回は、execution を持つ行（node_start など）にだけある（検証 35・47）。execution の無い行は、同じノードの、前に回を持った行の回を使う（繰り返しの回は、順に 1 つずつ動く。Archon の文書 guides/loop-nodes.md）。
// 繰り返しの外で動いた行（loopPath が空）は、その名前の覚えを消す（繰り返しの外の同じ名前のノードを、繰り返しの物にしない）。
// 抜ける条件の確かめの行は、step に、いちばん内の繰り返しの id しか無い。外の繰り返しの回は、その繰り返しをいちばん内に持つ行のうち、最後に回を持った行の回の道の、その繰り返しより外の所である（回の後に確かめるので、その回の行が前にある。外の繰り返しの並んで動くノードの行が間に入っても、取り違えない）。そういう行が前に無ければ、どの回の物か分からないので止める。
function inLoops(rows: Read[]): Row[] {
  const seen = new Map<string, Loop[]>(); // ノードの名前（両方の形）ごとの、最後に回を持った行の回
  const last = new Map<string, Loop[]>(); // いちばん内の繰り返しの id ごとの、最後に回を持った行の、回の道
  return rows.map(({ loop, ...row }): Row => {
    const { step, until } = row;
    if (until !== undefined) return untilIn(row, until, last);
    if (step === undefined) return { ...row, loop: [] };
    if (loop !== undefined) {
      const inner = loop.at(-1);
      if (inner !== undefined) last.set(inner.group, loop);
      return { ...row, step: remember(seen, loop, step), loop };
    }
    const found = seen.get(step) ?? [];
    return { ...row, step: named(found, step), loop: found };
  });
}
// 回を持った行の名前（両方の形）に、その回を覚える（繰り返しの外で動いた行なら、覚えを消す）。返すのは、外の繰り返しから順の名前
function remember(seen: Map<string, Loop[]>, loop: Loop[], step: string): string {
  const name = named(loop, step);
  for (const key of [step, name])
    if (loop.length > 0) seen.set(key, loop);
    else seen.delete(key);
  return name;
}
// 回の道の繰り返しの、外の繰り返しから順の名前（記録に出る形）
export const nameOf = (path: Loop[]) => path.map((l) => l.group).join(".");
// 繰り返しの中のノードの、外の繰り返しから順の名前（loop は、その外の繰り返しの回の道）
function named(loop: Loop[], step: string): string {
  const prefix = nameOf(loop);
  return prefix === "" || step.startsWith(`${prefix}.`) ? step : `${prefix}.${step}`;
}
// 抜ける条件の確かめの行に、外の繰り返しの回を付ける。last は、いちばん内の繰り返しごとの、前に回を持った行の回の道
function untilIn(row: Omit<Read, "loop">, until: NonNullable<Row["until"]>, last: Map<string, Loop[]>): Row {
  const path = last.get(until.group);
  if (path === undefined) throw changed(`the until_bash line of loop ${until.group} follows no line inside that loop`);
  return { ...row, until, loop: path.slice(0, -1) };
}
// 記録の 1 行
function readRow(line: string): Read {
  const x = json(line, "a line of workflow logs");
  if (!isObj(x) || typeof x.type !== "string" || typeof x.ts !== "string" || Number.isNaN(Date.parse(x.ts))) throw changed("a line of workflow logs has no type or ts");
  if (x.step !== undefined && typeof x.step !== "string") throw changed("a line of workflow logs has a step that is not text");
  if (x.type === "assistant" || x.type === "tool") throw new Stop("this run was recorded before Archon wrote provider_event lines, so the replay cannot tell which step each AI event belongs to");
  const execution = readExecution(x.execution);
  const event = x.type === "provider_event" ? readEvent(x.event) : undefined;
  return {
    type: among(TYPES, x.type) ? x.type : "other",
    ts: x.ts,
    ...(typeof x.step === "string" ? { step: x.step } : {}),
    ...(typeof x.error === "string" ? { error: x.error } : {}),
    ...(x.cause !== undefined ? { cause: x.cause } : {}),
    ...(typeof x.cost_usd === "number" ? { cost_usd: x.cost_usd } : {}),
    ...readUntil(x),
    ...execution,
    ...(event === undefined ? {} : { event }),
  };
}
// 行の execution のうち、読む所（Row の loop と fanOut と origin）。invocation の無い行は、loop を持たない
function readExecution(execution: unknown): Pick<Read, "loop" | "fanOut" | "origin"> {
  const invocation = isObj(execution) && isObj(execution.invocation) ? execution.invocation : undefined;
  const origin = isObj(execution) && isObj(execution.binding) ? execution.binding.sessionOrigin : undefined;
  if (origin !== undefined && !among(ORIGINS, origin)) throw changed("a line of workflow logs has an unknown sessionOrigin");
  const fanOut = invocation?.fanOutPath;
  return {
    ...(invocation === undefined ? {} : { loop: readLoops(invocation.loopPath, "a line of workflow logs") }),
    fanOut: Array.isArray(fanOut) && fanOut.length > 0,
    ...(origin === undefined ? {} : { origin }),
  };
}
// 繰り返しの抜ける条件の確かめの行（exec_output で、step が <繰り返しの id>-iteration-<回>、content が <until_bash>。検証 35）なら、Row の until
function readUntil(x: Record<string, unknown>): Pick<Row, "until"> {
  const [, group, n] = (x.type === "exec_output" && x.content === "<until_bash>" && typeof x.step === "string" ? x.step.match(/^(.+)-iteration-(\d+)$/) : null) ?? [];
  if (group === undefined || n === undefined) return {};
  return { until: { group, iteration: Number(n), ...(typeof x.exit_code === "number" ? { exit_code: x.exit_code } : {}) } };
}
// provider_event の行の event。読む種類の出来事で、要る欄が無ければ止める。知らない種類と、読まない状態（ツールの済んだ知らせなど）と、頼みの呼び出しから始まっていないサブタスクは、undefined（読まずに通す）。
export function readEvent(e: unknown): Event | undefined {
  if (!isObj(e) || typeof e.type !== "string") throw changed("a provider_event has no event type");
  const { type } = e;
  const str = (key: string) => {
    const value = e[key];
    if (typeof value !== "string") throw changed(`a ${type} event has no ${key}`);
    return value;
  };
  if (type === "tool_call") {
    if (!isObj(e.rawInput)) throw changed("a tool_call event has no rawInput");
    return { k: "call", id: str("toolCallId"), name: str("name"), raw: e.rawInput };
  }
  if (type === "tool_call_update") return e.status === "failed" ? { k: "failed", output: str("output") } : undefined;
  if (type === "agent_message_chunk") return { k: "said", text: str("text") };
  if (type === "warning") return { k: "warning", code: str("code"), message: str("message") };
  if (type !== "subtask" || typeof e.parentToolCallId !== "string") return undefined;
  return readSubtask(e.parentToolCallId, e, str);
}
// subtask の出来事。id は、頼んだ呼び出しの id。str は、出来事の文字の欄を読む物（無ければ止める）
function readSubtask(id: string, e: Record<string, unknown>, str: (key: string) => string): Event | undefined {
  if (e.status === "started") return { k: "sub", id, status: "started" };
  if (e.status === "running") return { k: "sub", id, status: "running", ...(typeof e.lastToolName === "string" ? { last: e.lastToolName } : {}) };
  if (e.status === "completed") return { k: "sub", id, status: "completed", summary: str("summary") };
  return undefined;
}
