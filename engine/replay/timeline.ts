// 実行の再生の、ステップごとの出来事の並び（timeline）。Archon の実行の記録を、流れの図の箱（ワークフローのノード）ごとに、時刻の順に並べ直す。足した訳と外す条件は、replay.ts の頭にある。
// 読む物は 3 つ: 実行の要約（archon workflow get <run-id> --json --verbose。ノードごとの出力の全文と、切れたかの印）、
// 実行の記録（archon workflow logs <run-id>。JSON の行。ノードの始まりと終わり、AI の発言、ツール、サブエージェント）、今のワークフローとステップの YAML（AI に渡した文を組み直す元）。
// Archon の出力は、境目（readRun、readRows、readLatest）で 1 回だけ読み、読む欄の形を確かめた型にする。形が違えば、Archon の出力が変わったとして止める（開発ルールの参考資料 8）。
// 記録のノードの名前（取り込んだステップのノードは <include の id>__<ノードの id>）は、Archon の文書（reference/workflow-language.md の「Namespacing」）による。
// 文は切らない。記録の側で切れている物（Archon が出力の印 outputTruncated を立てた物）は、そのまま出して、切れていると印を付ける。
// AI に実際に渡った文は、Archon の記録に残らないので、定義の文に、実行の記録の値を入れて組み直す（組み直した物だと、ページに出す）。渡されなかった入力は、定義の既定の値（default）を入れる。
// 記録から分からない物（値の無い記号、記録に無い出力、どの答えを使ったか）は、空や「使わなかった」にせず、分からないと印を付ける。
// 止める所: 定義に workflow: か loop_group: のノードがある（記録を読む前に止める）、記録の行が繰り返しか fan-out の中の物（loopPath、fanOutPath）、記録のノードが今の定義に無い、
// 済んだ実行で、定義のノードが記録に無い（どちらも、定義が実行の後で変わった）。扱えない実行を、いつどう見せるかは、方式設計書の「決めていない事項」にある。
// 止めるときの文は英語にする（再生を使う人の画面に出る。開発ルールの「定義に書くこと」）。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。

import { PLACE } from "../expand/expand";
import { type Doc, type Node, readDoc } from "../figure/figure";
import { tokens } from "../figure/spans";

// 実行の要約（workflow get --json --verbose）のうち、読む所。inputs は文書に無い欄で、版を上げたら確かめ直す（検証記録の検証 26）。
export type Run = { workflow_name: string; status: string; started_at?: string; metadata?: { inputs?: Record<string, unknown> }; nodes: RunNode[] };
type RunNode = { nodeId: string; state: string; output?: string; outputTruncated?: boolean };
// 実行の記録の 1 行のうち、読む所。event は、AI のツール（プロバイダー）の出来事を、そのまま入れた物（Archon の文書 reference/cli.md の workflow logs）。
export type Row = {
  type: string;
  ts: string;
  step?: string;
  error?: string;
  cause?: unknown;
  cost_usd?: number;
  execution?: { invocation?: { loopPath?: unknown[]; fanOutPath?: unknown[] } };
  event?: Record<string, unknown>;
};

// 記録から引いた値。JSON として読めて形のある物は value、ほかは文のまま text。truncated は、記録の側で切れた物。
type Got = ({ text: string } | { value: unknown }) & { truncated?: true };
// 組み直した文の、ひと続き。ref の無い物は、定義に書いた字。ref は、定義に書いた記号（$collect.output など）で、記録から値を引けた物と、引けなかった物（missing）がある。
// 切れた出力から欄を引けなかった物は、missing と truncated の両方を持つ。
export type Piece = { text: string } | ({ ref: string } & (Got | { missing: true; truncated?: true }));
// ステップの出来事。t は、実行の始まりからの時刻（ミリ秒）。
export type Item = { t: number } & (
  | { k: "system" | "prompt"; parts: Piece[] } // AI に渡した文（組み直した物）
  | { k: "say"; text: string } // AI の発言
  | { k: "tool"; name: string; line: string; who: "ai" | "unsure" | { sub: string } } // ツールの呼び出し。who は、呼んだ者: AI、サブエージェント（Agent の呼び出しの id）、unsure（サブエージェントが動いていて、誰の呼び出しか記録から決められない）
  | { k: "ask"; id: string; to: string; type?: string; text: string } // サブエージェントへの頼み。type は、記録に無ければ省く
  | { k: "reply"; id: string; text: string } // サブエージェントの返事
  | { k: "skill"; name: string; text: string }
  | { k: "answer"; value: unknown; used?: boolean } // AI の答え。used は、ワークフローが使った物か（答えを 2 回出した AI がある）。記録に出力が無く決められなければ省く
  | ({ k: "out" } & (Got | { missing: true })) // スクリプトの出力。missing は、実行の要約に出力が無い物
  | { k: "error" | "skipped" | "warning" | "fail" | "round"; text: string } // 失敗、飛ばし、AI のツールの注意、ツールの失敗、やり直し
  | { k: "wait"; d: number } // 記録の無い間（QUIET より長い物）
);
// 図の箱 1 つ（ワークフローのノード 1 つ）の出来事。
export type Step = { id: string; deps: string[]; kind: "agent" | "exec"; state: "waiting" | "running" | "done" | "failed" | "skipped"; from?: number; to?: number; items: Item[] };
export type Timeline = { workflow: string; run: string; status: string; started?: string; total: number; cost?: number; failure?: string; steps: Step[] };

const QUIET = 15000; // AI のステップで、記録がこれより長く無い間は、1 行の「記録なし」にする

// ---- Archon の出力を、境目で 1 回だけ読む ----
const changed = (what: string) => new Error(`Archon's output changed (${what}); the replay cannot read it. Check that Archon is the version in ARCHON_VERSION`);
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const json = (text: string, what: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    throw changed(`${what} is not JSON`);
  }
};
// workflow get <run-id> --json --verbose
export function readRun(text: string): Run {
  const x = json(text, "workflow get");
  if (!isObj(x) || typeof x.workflow_name !== "string" || typeof x.status !== "string" || !Array.isArray(x.nodes)) throw changed("workflow get has no workflow_name, status or nodes");
  const nodes = x.nodes.map((n): RunNode => {
    if (!isObj(n) || typeof n.nodeId !== "string" || typeof n.state !== "string" || (n.output !== undefined && typeof n.output !== "string"))
      throw changed("a node of workflow get has no nodeId or state");
    return { nodeId: n.nodeId, state: n.state, ...(typeof n.output === "string" ? { output: n.output, outputTruncated: n.outputTruncated === true } : {}) };
  });
  const inputs = isObj(x.metadata) && isObj(x.metadata.inputs) ? x.metadata.inputs : undefined;
  return {
    workflow_name: x.workflow_name,
    status: x.status,
    ...(typeof x.started_at === "string" ? { started_at: x.started_at } : {}),
    ...(inputs === undefined ? {} : { metadata: { inputs } }),
    nodes,
  };
}
// workflow logs <run-id>。行は足されることがあるので、知らない種類の行は読まずに通す（Archon の文書 reference/cli.md の workflow logs）。始まりの行の無い記録は、読めない。
export function readRows(text: string): Row[] {
  const rows = text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line): Row => {
      const x = json(line, "a line of workflow logs");
      if (!isObj(x) || typeof x.type !== "string" || typeof x.ts !== "string" || Number.isNaN(Date.parse(x.ts))) throw changed("a line of workflow logs has no type or ts");
      if (x.step !== undefined && typeof x.step !== "string") throw changed("a line of workflow logs has a step that is not text");
      const invocation = isObj(x.execution) && isObj(x.execution.invocation) ? x.execution.invocation : {};
      const list = (y: unknown) => (Array.isArray(y) ? y : undefined);
      const loopPath = list(invocation.loopPath);
      const fanOutPath = list(invocation.fanOutPath);
      return {
        type: x.type,
        ts: x.ts,
        ...(typeof x.step === "string" ? { step: x.step } : {}),
        ...(typeof x.error === "string" ? { error: x.error } : {}),
        ...(x.cause !== undefined ? { cause: x.cause } : {}),
        ...(typeof x.cost_usd === "number" ? { cost_usd: x.cost_usd } : {}),
        ...(loopPath === undefined && fanOutPath === undefined
          ? {}
          : { execution: { invocation: { ...(loopPath === undefined ? {} : { loopPath }), ...(fanOutPath === undefined ? {} : { fanOutPath }) } } }),
        ...(isObj(x.event) ? { event: x.event } : {}),
      };
    });
  if (rows[0]?.type !== "workflow_start") throw changed("workflow logs does not begin with workflow_start");
  return rows;
}
// workflow runs --json --limit 1 の、直近の実行の ID。実行が無ければ undefined。
export function readLatest(text: string): string | undefined {
  const x = json(text, "workflow runs");
  if (!isObj(x) || !Array.isArray(x.runs)) throw changed("workflow runs has no runs");
  const first: unknown = x.runs[0];
  if (first === undefined) return undefined;
  if (!isObj(first) || typeof first.id !== "string") throw changed("a run of workflow runs has no id");
  return first.id;
}

// ---- AI ごとの読み替え（いまは Claude Code の 1 つ） ----
// Archon は、AI のツールの出来事を、Archon の決めた種類（tool_call、agent_message_chunk、subtask など）で渡すが、ツールの名前と引数の欄は、AI のツールの物のままである。
// ここだけが、Claude Code のツールの名前と引数の欄を知る。ほかは、ここが返す形（Call）だけを見る。知らない名前のツールは、止めずに、普通のツールの行にする。
// AI を替えたら、ここを直す（方式設計書 2.8）。2 つ目の AI が来るまで、AI を選ぶ仕組みは作らない。
type Call =
  | { k: "ask"; to: string; type?: string; text: string; waits: boolean } // サブエージェントへの頼み。waits は、返るまで頼んだ AI が待つと、記録に書いてある物
  | { k: "skill"; name: string; text: string }
  | { k: "answer" } // 構造化した答え。値は、引数の全部
  | { k: "tool"; line: string }; // ほかのツール。line は、引数のうち 1 つ（パス、パターン、コマンドなど）。どれも無ければ、引数の全部
function claude(name: string, raw: Record<string, unknown>): Call {
  const str = (x: unknown) => (typeof x === "string" ? x : undefined);
  const type = str(raw.subagent_type);
  if (name === "Agent") return { k: "ask", to: str(raw.description) ?? "sub-agent", ...(type === undefined ? {} : { type }), text: str(raw.prompt) ?? "", waits: raw.run_in_background === false };
  if (name === "Skill") return { k: "skill", name: str(raw.skill) ?? "", text: str(raw.args) ?? "" };
  if (name === "StructuredOutput") return { k: "answer" };
  const key = ["file_path", "pattern", "command", "path", "url", "query"].find((k) => typeof raw[k] === "string");
  return { k: "tool", line: key === undefined ? JSON.stringify(raw) : String(raw[key]) };
}

export function timeline(repo: string, id: string, run: Run, rows: Row[]): Timeline {
  const file = `${PLACE.workflow}/${run.workflow_name}.yaml`;
  const flow = readDoc(repo, file);
  const changedAfter = "the definition changed after the run";
  const parts = new Map<string, Doc>(); // ステップの名前と、その YAML
  const owner = new Map<string, { step: string; inner?: Node; final: boolean }>(); // 記録のノードの名前と、それが属する図の箱。inner は、取り込んだステップの中のノード。final は、箱の済みを決めるノード（ステップの returns）
  for (const node of flow.nodes) {
    if (node.workflow !== undefined || node.loop_group !== undefined)
      throw new Error(
        `${run.workflow_name}: node ${node.id} ${node.workflow !== undefined ? "calls another workflow" : "is a loop (loop_group:)"}; replaying a run with such a node is not supported yet`,
      );
    if (node.include === undefined) {
      owner.set(node.id, { step: node.id, final: true });
      continue;
    }
    const doc = parts.get(node.include) ?? readDoc(repo, `${PLACE.step}/${node.include}.yaml`);
    parts.set(node.include, doc);
    for (const inner of doc.nodes) owner.set(`${node.id}__${inner.id}`, { step: node.id, inner, final: doc.returns === undefined || inner.id === doc.returns });
  }
  const spec = new Map(flow.nodes.map((node) => [node.id, node]));
  const outputs = new Map(run.nodes.map((node) => [node.nodeId, node]));
  const given = run.metadata?.inputs ?? {};

  // ---- 定義の文を、実行の値で埋める ----
  // ワークフローのノードの出力。取り込んだステップなら、そのステップが返すノードの出力。
  const outputOf = (node: string) => {
    const include = spec.get(node)?.include;
    return outputs.get(include === undefined ? node : `${node}__${parts.get(include)?.returns}`);
  };
  const fallback = (ref: string, doc: Doc | undefined, name: string): Piece => {
    const value = doc?.inputs?.[name]?.default;
    return value === undefined ? { ref, missing: true } : shaped(ref, value);
  };
  const lookup = (ref: string, step?: string): Piece[] => {
    const input = ref.match(/^\$INPUTS\.([\w-]+)$/)?.[1];
    if (input !== undefined) {
      if (step === undefined) return [Object.hasOwn(given, input) ? shaped(ref, given[input]) : fallback(ref, flow, input)];
      const passed = spec.get(step)?.with?.[input]; // ステップの入力は、ワークフローの with: が渡す物で、その中の記号はワークフローの値
      if (passed === undefined) return [fallback(ref, parts.get(spec.get(step)?.include ?? ""), input)];
      return typeof passed === "string" ? fill(passed) : [shaped(ref, passed)];
    }
    const [, head = "", path = ""] = ref.match(/^\$([\w-]+)\.output((?:\.[\w-]+)*)$/) ?? [];
    if (head === "") return [{ ref, missing: true }]; // ほかの記号（$ARTIFACTS_DIR など）は、Archon が動かすときに入れる値で、記録に無い
    const found = step === undefined ? outputOf(head) : outputs.get(`${step}__${head}`);
    if (found?.output === undefined) return [{ ref, missing: true }];
    const cut = found.outputTruncated === true ? { truncated: true as const } : {};
    let got: unknown = found.output;
    if (path !== "") {
      got = parse(found.output);
      for (const field of path.slice(1).split(".")) got = isObj(got) ? got[field] : undefined;
      if (got === undefined) return [{ ref, missing: true, ...cut }];
    }
    return [{ ...shaped(ref, got), ...cut }];
  };
  // 記号で割ると、記号は奇数番めに来る（流れの図と同じ切り方。engine/figure/spans.ts の tokens）
  const fill = (template: string, step?: string): Piece[] => tokens(template).flatMap((chunk, i) => (i % 2 === 1 ? lookup(chunk, step) : chunk === "" ? [] : [{ text: chunk }]));

  // ---- 記録を、箱ごとに並べる ----
  const steps = new Map<string, Step>(
    flow.nodes.map((node) => [
      node.id,
      {
        id: node.id,
        deps: node.depends_on ?? [],
        kind: node.include !== undefined && parts.get(node.include)?.nodes.some((n) => typeof n.prompt === "string") ? "agent" : "exec",
        state: "waiting",
        items: [],
      },
    ]),
  );
  const start = Date.parse(rows[0]?.ts ?? "");
  let total = 0;
  let cost: number | undefined;
  let failure: string | undefined;
  const named = new Set<string>(); // 記録の行が名指した箱
  const calls = new Map<string, string[]>(); // 記録のノードごとの、動いているサブエージェント（頼みの呼び出しの id）
  const sole = new Set<string>(); // 返るまで、頼んだ AI が待つサブエージェント。その間のツールの呼び出しは、そのサブエージェントの物
  const starts = new Map<string, number>();
  for (const row of rows) {
    const t = Date.parse(row.ts) - start;
    total = Math.max(total, t);
    if (row.type === "workflow_complete") cost = row.cost_usd;
    if (row.type === "workflow_error") failure = row.error;
    if (row.step === undefined) continue;
    const at = owner.get(row.step);
    if (at === undefined) throw new Error(`the run's records name node ${row.step}, which the current definition (${file}) does not have; ${changedAfter}`);
    const invocation = row.execution?.invocation;
    if ((invocation?.loopPath?.length ?? 0) > 0 || (invocation?.fanOutPath?.length ?? 0) > 0) throw new Error(`node ${row.step} ran in a loop or a fan-out; replaying those is not supported yet`);
    named.add(at.step);
    const step = steps.get(at.step);
    if (step === undefined) throw new Error(`no step ${at.step}`); // owner は flow.nodes から作るので、起きない
    const items = step.items;
    const push = (item: Item) => items.push(item);
    if (row.type === "node_start") {
      step.from ??= t;
      step.state = "running";
      const count = (starts.get(row.step) ?? 0) + 1;
      starts.set(row.step, count);
      if (count > 1) push({ t, k: "round", text: `${row.step}: attempt ${count}` });
      const inner = at.inner;
      if (inner !== undefined && typeof inner.prompt === "string") {
        if (typeof inner.systemPrompt === "string") push({ t, k: "system", parts: fill(inner.systemPrompt, at.step) });
        push({ t, k: "prompt", parts: fill(inner.prompt, at.step) });
      }
    } else if (row.type === "node_complete") {
      // 取り込んだステップは、返すノードが済んだときに済む（部品を並べるノードが済んでも、まだ動いている）
      if (!at.final) continue;
      if (step.state !== "failed") step.state = "done";
      step.to = t;
    } else if (row.type === "node_error") {
      step.state = "failed";
      step.from ??= t;
      step.to = t;
      push({ t, k: "error", text: `${row.step}: ${row.error ?? ""}` });
    } else if (row.type === "node_skipped") {
      // 待っている箱か、中のノードが済んだ後に、返すノードが飛ばされた箱を、飛ばしにする
      if (step.state === "waiting" || (at.final && step.state === "running")) {
        step.state = "skipped";
        step.from ??= t;
        push({ t, k: "skipped", text: JSON.stringify(row.cause ?? null) });
      }
    } else if (row.type === "exec_output" && at.inner === undefined) {
      // スクリプトの出力は、記録の行では末尾 2,000 字に切れているので、実行の要約から全文を引く
      const found = outputs.get(row.step);
      if (found?.output === undefined) push({ t, k: "out", missing: true });
      else {
        const value = parse(found.output);
        push({ t, k: "out", ...(value === undefined ? { text: found.output } : { value }), ...(found.outputTruncated === true ? { truncated: true as const } : {}) });
      }
    } else if (row.type === "provider_event" && row.event !== undefined) {
      event(row.step, row.event, t, items);
    }
  }
  // 済んだ実行では、定義のノードはどれも、動いたか飛ばされたかで記録に残る。どちらにも無いノードは、実行の後で足された物
  if (run.status === "completed")
    for (const node of flow.nodes)
      if (!named.has(node.id) && !run.nodes.some((n) => n.nodeId === node.id || n.nodeId.startsWith(`${node.id}__`)))
        throw new Error(`the current definition (${file}) has node ${node.id}, which the run's records do not name; ${changedAfter}`);

  // AI のツールの出来事 1 つを、箱の出来事にする。ツールの名前と引数は、AI ごとの読み替え（claude）を通して読む。
  function event(path: string, e: Record<string, unknown>, t: number, items: Item[]) {
    const raw = isObj(e.rawInput) ? e.rawInput : {};
    const str = (x: unknown) => (typeof x === "string" ? x : x === undefined ? "" : JSON.stringify(x));
    const live = calls.get(path) ?? [];
    calls.set(path, live);
    if (e.type === "tool_call") {
      const name = str(e.name);
      const id = str(e.toolCallId);
      const call = claude(name, raw);
      if (call.k === "ask") {
        if (call.waits) sole.add(id);
        items.push({ t, k: "ask", id, to: call.to, ...(call.type === undefined ? {} : { type: call.type }), text: call.text });
      } else if (call.k === "skill") items.push({ t, k: "skill", name: call.name, text: call.text });
      else if (call.k === "answer") {
        const final = outputs.get(path)?.output;
        items.push({ t, k: "answer", value: raw, ...(final === undefined ? {} : { used: Bun.deepEquals(parse(final), raw) }) });
      } else {
        const [only] = live;
        // 下の subtask の running で、持ち主が分かれば付け直す
        const who = live.length === 1 && only !== undefined && sole.has(only) ? { sub: only } : live.length > 0 ? ("unsure" as const) : ("ai" as const);
        items.push({ t, k: "tool", name, line: call.line, who });
      }
    } else if (e.type === "tool_call_update" && e.status === "failed") items.push({ t, k: "fail", text: str(e.output) });
    else if (e.type === "agent_message_chunk") items.push({ t, k: "say", text: str(e.text) });
    else if (e.type === "warning") items.push({ t, k: "warning", text: `${str(e.code)}: ${str(e.message)}` });
    else if (e.type === "subtask" && typeof e.parentToolCallId === "string") {
      const id = e.parentToolCallId;
      if (e.status === "started" && !live.includes(id)) live.push(id);
      else if (e.status === "running" && typeof e.lastToolName === "string") {
        // サブエージェントが直前に呼んだツールの名前が来る。直前のツールの呼び出しが同じ名前なら、その持ち主はこのサブエージェント
        const last = items.findLast((item) => item.k === "tool");
        if (last?.k === "tool" && last.name === e.lastToolName && typeof last.who === "string") last.who = { sub: id };
      } else if (e.status === "completed") {
        const at = live.indexOf(id);
        if (at >= 0) live.splice(at, 1);
        const text = str(e.summary);
        // サブエージェントの返事は、記録に 2 度入る（頼んだ AI の発言と、ここ）。発言の側を消し、ここで 1 度だけ出す
        const twice = items.findLastIndex((item) => item.k === "say" && item.text === text);
        if (twice >= 0) items.splice(twice, 1);
        items.push({ t, k: "reply", id, text });
      }
    }
  }

  // 記録の無い長い間を、1 行にする。
  for (const step of steps.values()) {
    if (step.kind !== "agent") continue;
    const out: Item[] = [];
    let prev: number | undefined;
    for (const item of [...step.items, ...(step.to === undefined ? [] : [{ t: step.to, k: "end" as const }])]) {
      if (prev !== undefined && item.t - prev > QUIET) out.push({ t: prev + 1, k: "wait", d: item.t - prev });
      prev = item.t;
      if (item.k !== "end") out.push(item);
    }
    step.items = out;
  }
  const started = rows[0]?.ts ?? run.started_at;
  return { workflow: run.workflow_name, run: id, status: run.status, ...(started === undefined ? {} : { started }), total, cost, failure, steps: [...steps.values()] };
}

// 値の記号 1 つの中身。文字の値は、JSON として読めて形があれば形のある値に、ほかは文のまま。文字でない値は、形のある値。
function shaped(ref: string, got: unknown): Piece {
  if (typeof got !== "string") return { ref, value: got };
  const value = parse(got);
  return isObj(value) || Array.isArray(value) ? { ref, value } : { ref, text: got };
}
// JSON として読めれば、読んだ値。読めなければ undefined。
function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
