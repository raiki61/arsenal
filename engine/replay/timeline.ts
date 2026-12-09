// 実行の再生の、ステップごとの出来事の並び（timeline）。Archon の実行の記録を、流れの図の箱（ワークフローのノード）ごとに、時刻の順に並べ直す。
// 読む物は 3 つ: 実行の要約（archon workflow get <run-id> --json --verbose。ノードごとの出力の全文と、切れたかの印）、
// 実行の記録（archon workflow logs <run-id>。JSON の行。ノードの始まりと終わり、AI の発言、ツール、下請け）、今のワークフローとステップの YAML（AI に渡した文を組み直す元）。
// 記録のノードの名前（取り込んだステップのノードは <include の id>__<ノードの id>）は、Archon の文書（reference/workflow-language.md の「Namespacing」）による。
// 文は切らない。記録の側で切れている物（Archon が出力の印 outputTruncated を立てた物）は、そのまま出して、切れていると印を付ける。
// AI に実際に渡った文は、Archon の記録に残らないので、定義の文に、実行の記録の値を入れて組み直す（組み直した物だと、ページに出す）。
// 止めるときの文は英語にする（再生を使う人の画面に出る。開発ルールの「定義に書くこと」）。
// 入れた日: 2026-12-10
// 外す条件: Archon が、実行の記録を流れの上で見せる道具を持ったとき。
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PLACE } from "../expand/expand";

// 実行の要約（workflow get --json --verbose）のうち、読む所。inputs は文書に無い欄で、版を上げたら確かめ直す（検証記録の検証 25）。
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

// 組み直した文の、ひと続き。ref は、定義に書いた記号（$collect.output など）で、その値の所だけに付く。値の無い記号は missing、記録の側で切れた値は truncated。
export type Piece = { text: string; ref?: string; value?: unknown; missing?: true; truncated?: true };
// ステップの出来事。t は、実行の始まりからの時刻（ミリ秒）。
export type Item = { t: number } & (
  | { k: "system" | "prompt"; parts: Piece[] } // AI に渡した文（組み直した物）
  | { k: "say"; text: string } // AI の発言
  | { k: "tool"; name: string; line: string; by?: string; unsure?: true } // ツールの呼び出し。by は、呼んだ下請け（Agent の呼び出しの id）。unsure は、下請けが動いていて、誰の呼び出しか記録から決められない物
  | { k: "ask"; id: string; to: string; type: string; text: string } // 下請けへの頼み
  | { k: "reply"; id: string; text: string } // 下請けの返事
  | { k: "skill"; name: string; text: string }
  | { k: "answer"; value: unknown; used: boolean } // AI の答え。used は、ワークフローが使った物か（答えを 2 回出した AI がある）
  | { k: "out"; text: string; value?: unknown; truncated?: true } // スクリプトの出力
  | { k: "error" | "skipped" | "warning" | "fail" | "round"; text: string } // 失敗、飛ばし、AI のツールの注意、ツールの失敗、やり直し
  | { k: "wait"; d: number } // 記録の無い間（QUIET より長い物）
);
// 図の箱 1 つ（ワークフローのノード 1 つ）の出来事。
export type Step = { id: string; deps: string[]; kind: "agent" | "exec"; state: "waiting" | "running" | "done" | "failed" | "skipped"; from?: number; to?: number; items: Item[] };
export type Timeline = { workflow: string; run: string; status: string; started: string; total: number; cost?: number; failure?: string; inputs: Record<string, unknown>; steps: Step[] };

type Node = Record<string, unknown> & { id: string; depends_on?: string[]; include?: string; workflow?: string; with?: Record<string, unknown> };
type Doc = { returns?: string; nodes: Node[] };
const QUIET = 15000; // AI のステップで、記録がこれより長く無い間は、1 行の「記録なし」にする
const REF = /(\$INPUTS\.[\w-]+|\$[\w-]+\.output(?:\.[\w-]+)*)/; // 定義の文の中の、値の記号（Archon の文書 reference/variables.md）

export function timeline(repo: string, id: string, run: Run, rows: Row[]): Timeline {
  const read = (file: string) => Bun.YAML.parse(readFileSync(join(repo, file), "utf8")) as Doc;
  const flow = read(`${PLACE.workflow}/${run.workflow_name}.yaml`);
  const parts = new Map<string, Doc>(); // ステップの名前と、その YAML
  const owner = new Map<string, { step: string; inner?: Node }>(); // 記録のノードの名前と、それが属する図の箱。inner は、取り込んだステップの中のノード
  for (const node of flow.nodes) {
    if (node.workflow !== undefined)
      throw new Error(`${run.workflow_name}: node ${node.id} calls another workflow; replaying a run with such a node is not supported yet (the called workflow is a separate run)`);
    if (node.include === undefined) {
      owner.set(node.id, { step: node.id });
      continue;
    }
    const doc = parts.get(node.include) ?? read(`${PLACE.step}/${node.include}.yaml`);
    parts.set(node.include, doc);
    for (const inner of doc.nodes) owner.set(`${node.id}__${inner.id}`, { step: node.id, inner });
  }
  const spec = new Map(flow.nodes.map((node) => [node.id, node]));
  const outputs = new Map(run.nodes.map((node) => [node.nodeId, node]));
  const inputs = run.metadata?.inputs ?? {};

  // ---- 定義の文を、実行の値で埋める ----
  // ワークフローのノードの出力。取り込んだステップなら、そのステップが返すノードの出力。
  const outputOf = (node: string) => {
    const include = spec.get(node)?.include;
    return outputs.get(include === undefined ? node : `${node}__${parts.get(include)?.returns}`);
  };
  const lookup = (ref: string, step?: string): Piece[] => {
    const missing: Piece = { text: ref, ref, missing: true };
    if (ref.startsWith("$INPUTS.")) {
      const name = ref.slice("$INPUTS.".length);
      if (step === undefined) return Object.hasOwn(inputs, name) ? [value(ref, inputs[name])] : [missing];
      const given = spec.get(step)?.with?.[name]; // ステップの入力は、ワークフローの with: が渡す文で、その中の記号はワークフローの値
      return typeof given === "string" ? fill(given) : [missing];
    }
    const [head = "", , ...fields] = ref.slice(1).split(".");
    const found = step === undefined ? outputOf(head) : outputs.get(`${step}__${head}`);
    if (found?.output === undefined) return [missing];
    let got: unknown = found.output;
    if (fields.length > 0) {
      got = parse(found.output);
      for (const field of fields) got = typeof got === "object" && got !== null ? (got as Record<string, unknown>)[field] : undefined;
      if (got === undefined) return [missing];
    }
    return [{ ...value(ref, got), ...(found.outputTruncated === true ? { truncated: true as const } : {}) }];
  };
  // 記号で割ると、記号は奇数番めに来る（REF の括弧で、割った記号も残る）
  const fill = (template: string, step?: string): Piece[] => template.split(REF).flatMap((chunk, i) => (i % 2 === 1 ? lookup(chunk, step) : chunk === "" ? [] : [{ text: chunk }]));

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
  const calls = new Map<string, string[]>(); // 記録のノードごとの、動いている下請け（Agent の呼び出しの id）
  const sole = new Set<string>(); // 返るまで、頼んだ AI が待つ下請け（run_in_background が false）。その間のツールの呼び出しは、その下請けの物
  const starts = new Map<string, number>();
  for (const row of rows) {
    const t = Date.parse(row.ts) - start;
    total = Math.max(total, t);
    if (row.type === "workflow_complete") cost = row.cost_usd;
    if (row.type === "workflow_error") failure = row.error;
    if (row.step === undefined) continue;
    const at = owner.get(row.step);
    if (at === undefined)
      throw new Error(`the run's records name node ${row.step}, which the current definition (${PLACE.workflow}/${run.workflow_name}.yaml) does not have; the definition changed after the run`);
    const invocation = row.execution?.invocation;
    if ((invocation?.loopPath?.length ?? 0) > 0 || (invocation?.fanOutPath?.length ?? 0) > 0) throw new Error(`node ${row.step} ran in a loop or a fan-out; replaying those is not supported yet`);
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
      if (step.state !== "failed") step.state = "done";
      step.to = t;
    } else if (row.type === "node_error") {
      step.state = "failed";
      step.to = t;
      push({ t, k: "error", text: `${row.step}: ${row.error ?? ""}` });
    } else if (row.type === "node_skipped") {
      if (step.state === "waiting") {
        step.state = "skipped";
        step.from = t;
        push({ t, k: "skipped", text: JSON.stringify(row.cause ?? null) });
      }
    } else if (row.type === "exec_output" && at.inner === undefined) {
      // スクリプトの出力は、記録の行では末尾 2,000 字に切れているので、実行の要約から全文を引く
      const found = outputs.get(row.step);
      const text = found?.output ?? "";
      push({ t, k: "out", text, value: parse(text), ...(found?.outputTruncated === true ? { truncated: true as const } : {}) });
    } else if (row.type === "provider_event" && row.event !== undefined) {
      event(row.step, row.event, t, items);
    }
  }

  // AI のツールの出来事 1 つを、箱の出来事にする。
  function event(path: string, e: Record<string, unknown>, t: number, items: Item[]) {
    const raw = (typeof e.rawInput === "object" && e.rawInput !== null ? e.rawInput : {}) as Record<string, unknown>;
    const str = (x: unknown) => (typeof x === "string" ? x : x === undefined ? "" : JSON.stringify(x));
    const live = calls.get(path) ?? [];
    calls.set(path, live);
    if (e.type === "tool_call") {
      const name = str(e.name);
      const call = str(e.toolCallId);
      if (name === "Agent") {
        if (raw.run_in_background === false) sole.add(call);
        items.push({ t, k: "ask", id: call, to: str(raw.description), type: str(raw.subagent_type), text: str(raw.prompt) });
      } else if (name === "Skill") items.push({ t, k: "skill", name: str(raw.skill), text: str(raw.args) });
      else if (name === "StructuredOutput") {
        const final = outputs.get(path)?.output;
        items.push({ t, k: "answer", value: raw, used: final !== undefined && Bun.deepEquals(parse(final), raw) });
      } else {
        const key = ["file_path", "pattern", "command", "path", "url", "query"].find((k) => typeof raw[k] === "string");
        const item: Item = { t, k: "tool", name, line: key === undefined ? JSON.stringify(raw) : str(raw[key]) };
        const [only] = live;
        if (live.length === 1 && only !== undefined && sole.has(only)) item.by = only;
        else if (live.length > 0) item.unsure = true; // 下の subtask の running で、持ち主が分かれば付け直す
        items.push(item);
      }
    } else if (e.type === "tool_call_update" && e.status === "failed") items.push({ t, k: "fail", text: str(e.output) });
    else if (e.type === "agent_message_chunk") items.push({ t, k: "say", text: str(e.text) });
    else if (e.type === "warning") items.push({ t, k: "warning", text: `${str(e.code)}: ${str(e.message)}` });
    else if (e.type === "subtask" && typeof e.parentToolCallId === "string") {
      const call = e.parentToolCallId;
      if (e.status === "started" && !live.includes(call)) live.push(call);
      else if (e.status === "running" && typeof e.lastToolName === "string") {
        // 下請けが直前に呼んだツールの名前が来る。直前のツールの呼び出しが同じ名前なら、その持ち主はこの下請け
        const last = items.findLast((item) => item.k === "tool");
        if (last?.k === "tool" && last.name === e.lastToolName && last.by === undefined) {
          last.by = call;
          delete last.unsure;
        }
      } else if (e.status === "completed") {
        const at = live.indexOf(call);
        if (at >= 0) live.splice(at, 1);
        const text = str(e.summary);
        // 下請けの返事は、記録に 2 度入る（頼んだ AI の発言と、ここ）。発言の側を消し、ここで 1 度だけ出す
        const twice = items.findLastIndex((item) => item.k === "say" && item.text === text);
        if (twice >= 0) items.splice(twice, 1);
        items.push({ t, k: "reply", id: call, text });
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
  return { workflow: run.workflow_name, run: id, status: run.status, started: rows[0]?.ts ?? run.started_at ?? "", total, cost, failure, inputs, steps: [...steps.values()] };
}

// 値の記号 1 つの中身。文字の値は文のまま、ほかは形のある値として出す。
function value(ref: string, got: unknown): Piece {
  if (typeof got !== "string") return { text: JSON.stringify(got), ref, value: got };
  const shaped = parse(got);
  return typeof shaped === "object" && shaped !== null ? { text: got, ref, value: shaped } : { text: got, ref };
}
// JSON として読めれば、読んだ値。読めなければ undefined。
function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
