// 実行の再生の、ステップごとの出来事の並び（timeline）。Archon の実行の記録を、流れの図の箱（ワークフローのノード）ごとに、時刻の順に並べ直す。足した訳と外す条件は、replay.ts の頭にある。
// 読む物は 3 つ: 実行の要約（archon workflow get <run-id> --json --verbose。ノードごとの出力の全文と、切れたかの印）、
// 実行の記録（archon workflow logs <run-id>。JSON の行。ノードの始まりと終わり、AI の発言、ツール、サブエージェント）、流れの図が今の定義から組んだ図（箱ごとの、記録のノードと、AI に渡す文。engine/figure/figure.ts の Work）。
// 定義の YAML は、ここでは読まない（読み方と、文の中の記号の切り方は、図の側の 1 か所にだけある）。
// Archon の出力は、境目（readRun、readRows とその中の readEvent、readLatest）で 1 回だけ読み、読む欄の形を確かめた型にする。形が違えば、Archon の出力が変わったとして止める（開発ルールの参考資料 8）。
// 文は切らない。記録の側で切れている物（Archon が出力の印 outputTruncated を立てた物）は、そのまま出して、切れていると印を付ける。
// AI に実際に渡った文は、Archon の記録に残らないので、図が付けた文の記号に、実行の記録の値を入れて組み直す（組み直した物だと、ページに出す）。渡されなかった入力は、定義の既定の値（default）を入れる。
// 記録から分からない物（値の無い記号、記録に無い出力、どの答えを使ったか）は、空や「使わなかった」にせず、分からないと印を付ける。
// 止める所: 定義に workflow: か loop_group: のノードがある（どちらも図の枠 figure.frames になる。記録を並べる前に止める）、記録の行が繰り返しか fan-out の中の物（loopPath、fanOutPath）、記録のノードが今の定義に無い、
// 済んだ実行で、定義のノードが記録に無い（どちらも、定義が実行の後で変わった）。実行のワークフローの定義が無い（実行の後で名前を替えたか消した）ときは、その前に図を組む所で止まる。扱えない実行を、いつどう見せるかは、方式設計書の「決めていない事項」にある。
// 止めるときは、英語の文で Stop（engine/figure/figure.ts）を投げる（再生を使う人の画面に出る。開発ルールの「定義に書くこと」）。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。

import { type Chunk, type Figure, Stop, type Work, workflowFile } from "../figure/figure";
import { RETURNS } from "../figure/stage";
import { isObj } from "./template/words";

// 実行の要約（workflow get --json --verbose）のうち、読む所。inputs は、実行に渡した入力（metadata.inputs。文書に無い欄で、版を上げたら確かめ直す。検証記録の検証 31）。
// status は、実行の状態（Archon の文書 reference/cli.md の workflow status に書かれた 6 つ）。
const STATUSES = ["pending", "running", "paused", "completed", "failed", "cancelled"] as const;
export type Run = { workflow_name: string; status: (typeof STATUSES)[number]; inputs?: Record<string, unknown>; nodes: RunNode[] };
// output は、ノードの出力の全文と、記録の側で切れたか（Archon の印 outputTruncated）。出力の無いノードは持たない。
type RunNode = { nodeId: string; output?: { text: string; truncated?: true } };
// 実行の記録の 1 行のうち、読む所。event は、AI のツール（プロバイダー）の出来事のうち、読む物（Event）。
// nested は、繰り返しか fan-out の中の行（execution.invocation の loopPath か fanOutPath が空でない）。
// origin は、AI のノードの会話の始まり方（execution.binding.sessionOrigin。Archon の文書 reference/node-execution.md に書かれた 3 つ）。記録に無ければ省く。
// type は、読む種類の行の種類。ほかの種類の行は other にする（比べる字を書き誤ると、型で分かる）。
const TYPES = ["workflow_start", "workflow_complete", "workflow_error", "node_start", "node_complete", "node_error", "node_skipped", "exec_output", "provider_event"] as const;
const ORIGINS = ["fresh", "resumed", "resume-failed-cold"] as const;
export type Row = { type: (typeof TYPES)[number] | "other"; ts: string; step?: string; error?: string; cause?: unknown; cost_usd?: number; nested: boolean; origin?: Origin; event?: Event };
export type Origin = (typeof ORIGINS)[number];
const among = <T extends string>(list: readonly T[], x: unknown): x is T => list.includes(x as T);
// AI のツールの出来事のうち、読む物。Archon は、出来事を Archon の決めた種類（tool_call など）で渡す（Archon の文書 reference/cli.md の workflow logs。欄は、検証記録の検証 31 で確かめた物）。
// call はツールの呼び出し（raw は引数。名前と引数の欄は AI のツールの物のままなので、下の claude が読み替える）、failed はツールの失敗、said は発言、warning は注意、
// sub はサブエージェント（id は、頼んだ呼び出しの id。running の last は、サブエージェントが直前に呼んだツールの名前で、記録に無いこともある）。
type Event =
  | { k: "call"; id: string; name: string; raw: Record<string, unknown> }
  | { k: "failed"; output: string }
  | { k: "said"; text: string }
  | { k: "warning"; code: string; message: string }
  | { k: "sub"; id: string; status: "started" }
  | { k: "sub"; id: string; status: "running"; last?: string }
  | { k: "sub"; id: string; status: "completed"; summary: string };

// 記録から引いた値。JSON として読めて形のある物は value、ほかは文のまま text。truncated は、記録の側で切れた物。
type Got = ({ text: string } | { value: unknown }) & { truncated?: true };
// 組み直した文の、ひと続き。ref の無い物は、定義に書いた字。ref は、定義に書いた記号（$collect.output など）で、記録から値を引けた物と、引けなかった物（missing）がある。
// 切れた出力から欄を引けなかった物は、missing と truncated の両方を持つ。
export type Piece = { text: string } | ({ ref: string } & (Got | { missing: true; truncated?: true }));
// ステップの出来事。t は、実行の始まりからの時刻（ミリ秒）。
export type Item = { t: number } & (
  | { k: "system" | "prompt"; parts: Piece[]; resumes?: Resumes } // AI に渡した文（組み直した物）
  | { k: "say"; text: string } // AI の発言
  | { k: "tool"; name: string; line: string; who: "ai" | "unsure" | { sub: string } } // ツールの呼び出し。who は、呼んだ者: AI、サブエージェント（Agent の呼び出しの id）、unsure（サブエージェントが動いていて、誰の呼び出しか記録から決められない）
  | { k: "ask"; id: string; to: string; type?: string; text: string } // サブエージェントへの頼み。type は、サブエージェントの種類。記録に無いか、AI のツールの既定の種類なら省く
  | { k: "reply"; id: string; text: string } // サブエージェントの返事
  | { k: "skill"; name: string; text: string }
  // AI の答え。used は、ワークフローが、この答えを箱の出力として使ったか。受け取るステップへ渡すのは、used が false でない答えだけ（決めるのは、ページの state.ts の hands）。
  // 箱は、出力を決めるノード（exit）の出力を渡すので、exit より前の AI のノードの答え（同じ会話を続ける 2 つ目の AI のノードに代わられる答え）は false。
  // exit の答えは、exit の出力と同じなら true、違えば false（答えを 2 回出した AI の 1 回目）。exit の出力が記録に無いか、JSON として読めず、決められなければ省く。
  | { k: "answer"; value: unknown; used?: boolean }
  | ({ k: "out" } & (Got | { missing: true })) // スクリプトの出力。missing は、実行の要約に出力が無い物
  | { k: "error"; node: string; error?: string } // ノードの失敗。node は記録のノードの名前、error は失敗の訳（記録に無ければ省く）
  | { k: "skipped"; cause: unknown } // 飛ばし。cause は、記録にある飛ばした訳のまま
  | { k: "warning"; code: string; message: string } // AI のツールの注意
  | { k: "fail"; text: string } // ツールの失敗
  | { k: "round"; node: string; attempt: number } // やり直し。attempt は、何回めか
  | { k: "wait"; d: number } // 記録の無い間（QUIET より長い物）
);
// 前のノードの会話を分岐して続けた AI のノードの、続けた元。node は、定義（context: { resume: <ノード> }）が指す元のノードの記録の名前、origin は、記録の会話の始まり方（Row の origin。記録に無ければ省く）。
export type Resumes = { node: string; origin?: Origin };
// 図の箱 1 つ（ワークフローのノード 1 つ）の出来事。状態ごとに、持つ時刻が決まる: from は動き出した時刻（飛ばしは、飛ばされた時刻か、中のノードが動き出した時刻）、to は済んだか失敗した時刻。
// returns は、箱の出力をワークフローが返す物（返す物の札へ線がある）。
export type Step = { id: string; deps: string[]; kind: "agent" | "exec"; returns?: true; items: Item[] } & Times;
type Times =
  | { state: "waiting" } // 記録にまだ出ていない
  | { state: "running"; from: number }
  | { state: "skipped"; from: number }
  | { state: "done" | "failed"; from: number; to: number };
export type Timeline = { workflow: string; status: Run["status"]; started: string; total: number; cost?: number; failure?: string; steps: Step[] };

const QUIET = 15000; // AI のステップで、記録がこれより長く無い間は、1 行の「記録なし」にする

// ---- Archon の出力を、境目で 1 回だけ読む ----
const changed = (what: string) => new Stop(`Archon's output changed (${what}); the replay cannot read it. Check that Archon is the version in ARCHON_VERSION`);
const json = (text: string, what: string): unknown => {
  const x = parse(text);
  if (x === undefined) throw changed(`${what} is not JSON`);
  return x;
};
// workflow get <run-id> --json --verbose
export function readRun(text: string): Run {
  const x = json(text, "workflow get");
  if (!isObj(x) || typeof x.workflow_name !== "string" || !among(STATUSES, x.status) || !Array.isArray(x.nodes)) throw changed("workflow get has no workflow_name, known status or nodes");
  const nodes = x.nodes.map((n): RunNode => {
    if (!isObj(n) || typeof n.nodeId !== "string" || (n.output !== undefined && typeof n.output !== "string")) throw changed("a node of workflow get has no nodeId");
    return { nodeId: n.nodeId, ...(typeof n.output === "string" ? { output: { text: n.output, ...(n.outputTruncated === true ? { truncated: true as const } : {}) } } : {}) };
  });
  const inputs = isObj(x.metadata) && isObj(x.metadata.inputs) ? x.metadata.inputs : undefined;
  return { workflow_name: x.workflow_name, status: x.status, ...(inputs === undefined ? {} : { inputs }), nodes };
}
// workflow logs <run-id>。行は足されることがあるので、知らない種類の行は読まずに通す（Archon の文書 reference/cli.md の workflow logs）。始まりの行の無い記録は、読めない。
// provider_event の行より前の形の記録（AI の出来事が、ステップの無い assistant と tool の行にある。同じ文書）は、ステップの出来事を引けないので止める。
export function readRows(text: string): Row[] {
  const rows = text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line): Row => {
      const x = json(line, "a line of workflow logs");
      if (!isObj(x) || typeof x.type !== "string" || typeof x.ts !== "string" || Number.isNaN(Date.parse(x.ts))) throw changed("a line of workflow logs has no type or ts");
      if (x.step !== undefined && typeof x.step !== "string") throw changed("a line of workflow logs has a step that is not text");
      if (x.type === "assistant" || x.type === "tool") throw new Stop("this run was recorded before Archon wrote provider_event lines, so the replay cannot tell which step each AI event belongs to");
      const invocation = isObj(x.execution) && isObj(x.execution.invocation) ? x.execution.invocation : {};
      const origin = isObj(x.execution) && isObj(x.execution.binding) ? x.execution.binding.sessionOrigin : undefined;
      if (origin !== undefined && !among(ORIGINS, origin)) throw changed("a line of workflow logs has an unknown sessionOrigin");
      const some = (y: unknown) => Array.isArray(y) && y.length > 0;
      const event = x.type === "provider_event" ? readEvent(x.event) : undefined;
      return {
        type: among(TYPES, x.type) ? x.type : "other",
        ts: x.ts,
        ...(typeof x.step === "string" ? { step: x.step } : {}),
        ...(typeof x.error === "string" ? { error: x.error } : {}),
        ...(x.cause !== undefined ? { cause: x.cause } : {}),
        ...(typeof x.cost_usd === "number" ? { cost_usd: x.cost_usd } : {}),
        nested: some(invocation.loopPath) || some(invocation.fanOutPath),
        ...(origin === undefined ? {} : { origin }),
        ...(event === undefined ? {} : { event }),
      };
    });
  if (rows[0]?.type !== "workflow_start") throw changed("workflow logs does not begin with workflow_start");
  return rows;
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
  const id = e.parentToolCallId;
  if (e.status === "started") return { k: "sub", id, status: "started" };
  if (e.status === "running") return { k: "sub", id, status: "running", ...(typeof e.lastToolName === "string" ? { last: e.lastToolName } : {}) };
  if (e.status === "completed") return { k: "sub", id, status: "completed", summary: str("summary") };
  return undefined;
}
// workflow runs --json --limit 1 の、直近の実行の ID。実行が無ければ undefined。
// いまの場所が Archon に登録されていない git の作業ツリーだと、Archon は全部のプロジェクトの実行を返し、scopeFallback を true にする（Archon の文書 reference/cli.md の workflow runs）。そのときは、別のプロジェクトの実行を選ばないように止める。
export function readLatest(text: string): string | undefined {
  const x = json(text, "workflow runs");
  if (!isObj(x) || !Array.isArray(x.runs)) throw changed("workflow runs has no runs");
  if (x.scopeFallback === true) throw new Stop("Archon does not know this folder as a project, so it listed the runs of every project; pass a run id");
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
  | { k: "ask"; to: string; type?: string; text: string; waits: boolean } // サブエージェントへの頼み。type は、既定（Claude Code の general-purpose）でない種類だけ。waits は、返るまで頼んだ AI が待つと、記録に書いてある物
  | { k: "skill"; name: string; text: string }
  | { k: "answer" } // 構造化した答え。値は、引数の全部
  | { k: "tool"; line: string }; // ほかのツール。line は、引数のうち 1 つ（パス、パターン、コマンドなど）。どれも無ければ、引数の全部
function claude(name: string, raw: Record<string, unknown>): Call {
  const str = (x: unknown) => (typeof x === "string" ? x : undefined);
  const type = raw.subagent_type === "general-purpose" ? undefined : str(raw.subagent_type);
  if (name === "Agent") return { k: "ask", to: str(raw.description) ?? "sub-agent", ...(type === undefined ? {} : { type }), text: str(raw.prompt) ?? "", waits: raw.run_in_background === false };
  if (name === "Skill") return { k: "skill", name: str(raw.skill) ?? "", text: str(raw.args) ?? "" };
  if (name === "StructuredOutput") return { k: "answer" };
  const key = ["file_path", "pattern", "command", "path", "url", "query"].find((k) => typeof raw[k] === "string");
  return { k: "tool", line: key === undefined ? JSON.stringify(raw) : String(raw[key]) };
}

export function timeline(figure: Figure, run: Run, rows: Row[]): Timeline {
  const file = workflowFile(run.workflow_name);
  const changedAfter = "the definition changed after the run";
  const frame = figure.frames[0];
  if (frame !== undefined) {
    const what = frame.kind === "loop" ? "repeats its nodes in a loop" : "calls another workflow";
    throw new Stop(`${run.workflow_name}: node ${frame.id} ${what}; replaying a run with such a node is not supported yet`);
  }
  const slots: { step: Step }[] = []; // 図の箱ごとの、いまの出来事と状態。定義の順。状態が替わったら、step を替える
  const owner = new Map<string, { slot: { step: Step }; node: Work["nodes"][number]; exit: string }>(); // 記録のノードの名前と、そのノードと、それが属する図の箱と、箱の済みと出力を決めるノード
  const ids = new Set(figure.boxes.flatMap((box) => (box.work === undefined ? [] : [box.id]))); // ワークフローのノードの箱（入口と返す物の札は、work を持たない）
  for (const box of figure.boxes) {
    if (box.work === undefined) continue;
    const { exit, nodes } = box.work;
    // 依存は、ほかの箱から入る線（入口の札からの線は除く）。種類は、中に AI のノードがあれば AI のステップ
    const deps = [...new Set(figure.edges.flatMap((edge) => (edge.to === box.id && ids.has(edge.from) ? [edge.from] : [])))];
    const returns = figure.edges.some((edge) => edge.from === box.id && edge.to === RETURNS) ? { returns: true as const } : {};
    const step: Step = { id: box.id, deps, kind: nodes.some((node) => node.ai !== undefined) ? "agent" : "exec", ...returns, state: "waiting", items: [] };
    const slot = { step };
    slots.push(slot);
    for (const node of nodes) owner.set(node.name, { slot, node, exit });
  }
  // ノードごとの出力を、1 度だけ読んだ形。text は全文、value は JSON として読んだ値（読めなければ undefined）、truncated は記録の側で切れた印。出力の無いノードは入れない
  type Output = NonNullable<RunNode["output"]> & { value: unknown };
  const outputs = new Map(run.nodes.flatMap((node): [string, Output][] => (node.output === undefined ? [] : [[node.nodeId, { ...node.output, value: parse(node.output.text) }]])));

  // ---- 図が付けた文の記号を、実行の値で埋める ----
  const lookup = (chunk: Chunk): Piece => {
    if ("text" in chunk) return chunk;
    const { ref } = chunk;
    if ("node" in chunk) {
      const found = outputs.get(chunk.node);
      if (found === undefined) return { ref, missing: true };
      const { text, value, ...cut } = found;
      if (chunk.path.length === 0) return { ...shaped(ref, text, value), ...cut };
      let got = value;
      for (const field of chunk.path) got = isObj(got) ? got[field] : undefined;
      return got === undefined ? { ref, missing: true, ...cut } : { ...shaped(ref, got), ...cut };
    }
    if (chunk.input !== undefined) {
      if (run.inputs === undefined) return { ref, missing: true }; // 記録に渡した入力が無ければ、渡されたかも分からない
      if (Object.hasOwn(run.inputs, chunk.input)) return shaped(ref, run.inputs[chunk.input]);
    }
    return chunk.value !== undefined ? shaped(ref, chunk.value) : { ref, missing: true };
  };

  // ---- 記録を、箱ごとに並べる ----
  // 始まりの時刻は、記録の最初の行（readRows が、workflow_start で始まることを確かめている）
  const started = rows[0].ts;
  const start = Date.parse(started);
  let total = 0;
  let cost: number | undefined;
  let failure: string | undefined;
  const named = new Set<string>(); // 記録（行か、実行の要約のノード）が名指したノード
  const calls = new Map<string, string[]>(); // 記録のノードごとの、動いているサブエージェント（頼みの呼び出しの id）
  const sole = new Set<string>(); // 返るまで、頼んだ AI が待つサブエージェント。その間のツールの呼び出しは、そのサブエージェントの物
  const starts = new Map<string, number>();
  for (const node of run.nodes) named.add(node.nodeId);
  // 箱の状態を替える。出来事の並び（items）は、同じ物を引き継ぐ
  const change = (slot: { step: Step }, next: Exclude<Times, { state: "waiting" }>) => {
    const { id, deps, kind, returns, items } = slot.step;
    slot.step = { id, deps, kind, ...(returns === undefined ? {} : { returns }), items, ...next };
  };
  for (const row of rows) {
    const t = Date.parse(row.ts) - start;
    total = Math.max(total, t);
    if (row.type === "workflow_complete") cost = row.cost_usd;
    if (row.type === "workflow_error") failure = row.error;
    if (row.step === undefined) continue;
    const at = owner.get(row.step);
    if (at === undefined) throw new Stop(`the run's records name node ${row.step}, which the current definition (${file}) does not have; ${changedAfter}`);
    if (row.nested) throw new Stop(`node ${row.step} ran in a loop or a fan-out; replaying those is not supported yet`);
    const { slot } = at;
    const { step } = slot;
    const { id: box, items } = step;
    named.add(row.step);
    const from = step.state === "waiting" ? t : step.from;
    const push = (item: Item) => items.push(item);
    if (row.type === "node_start") {
      change(slot, { state: "running", from });
      const count = (starts.get(row.step) ?? 0) + 1;
      starts.set(row.step, count);
      if (count > 1) push({ t, k: "round", node: row.step, attempt: count });
      const { ai } = at.node;
      if (ai !== undefined) {
        const resumes = ai.resumes === undefined ? {} : { resumes: { node: ai.resumes, ...(row.origin === undefined ? {} : { origin: row.origin }) } };
        if (ai.system !== undefined) push({ t, k: "system", parts: ai.system.map(lookup), ...resumes });
        push({ t, k: "prompt", parts: ai.prompt.map(lookup), ...resumes });
      }
    } else if (row.type === "node_complete") {
      // 取り込んだステップは、返すノードが済んだときに済む（部品を並べるノードが済んでも、まだ動いている）
      if (row.step !== at.exit) continue;
      change(slot, { state: step.state === "failed" ? "failed" : "done", from, to: t });
    } else if (row.type === "node_error") {
      change(slot, { state: "failed", from, to: t });
      push({ t, k: "error", node: row.step, ...(row.error === undefined ? {} : { error: row.error }) });
    } else if (row.type === "node_skipped") {
      // 待っている箱か、中のノードが済んだ後に、返すノードが飛ばされた箱を、飛ばしにする
      if (step.state === "waiting" || (row.step === at.exit && step.state === "running")) {
        change(slot, { state: "skipped", from });
        push({ t, k: "skipped", cause: row.cause ?? null });
      }
    } else if (row.type === "exec_output" && row.step === box) {
      // スクリプトの出力は、記録の行では末尾だけに切れている（Archon の文書 guides/script-nodes.md）ので、実行の要約から全文を引く
      const found = outputs.get(row.step);
      if (found === undefined) push({ t, k: "out", missing: true });
      else {
        const { text, value, ...cut } = found;
        push({ t, k: "out", ...(value === undefined ? { text } : { value }), ...cut });
      }
    } else if (row.event !== undefined) {
      event(row.step, at.exit, row.event, t, items);
    }
  }
  // 済んだ実行では、定義のノードはどれも、動いたか飛ばされたかで記録に残る。どちらにも無いノードは、実行の後で足された物（取り込んだステップの中に足されたノードも。箱で見ると、足された返すノードを待って、箱が済まないままになる）
  if (run.status === "completed")
    for (const name of owner.keys()) if (!named.has(name)) throw new Stop(`the current definition (${file}) has node ${name}, which the run's records do not name; ${changedAfter}`);

  // AI のツールの出来事 1 つを、箱の出来事にする。path は記録のノード、exit は、その箱の出力を決めるノード。ツールの名前と引数は、AI ごとの読み替え（claude）を通して読む。
  function event(path: string, exit: string, e: Event, t: number, items: Item[]) {
    const live = calls.get(path) ?? [];
    calls.set(path, live);
    if (e.k === "call") {
      const { id, name } = e;
      const call = claude(name, e.raw);
      if (call.k === "ask") {
        if (call.waits) sole.add(id);
        items.push({ t, k: "ask", id, to: call.to, ...(call.type === undefined ? {} : { type: call.type }), text: call.text });
      } else if (call.k === "skill") items.push({ t, k: "skill", name: call.name, text: call.text });
      else if (call.k === "answer") {
        // 箱が渡すのは、exit のノードの出力（実行の要約）。exit より前のノードの答えは、使われない。exit の答えは、その出力と同じ物を使った物にする。出力が JSON として読めなければ（切れた出力など）、どの答えを使ったかは決められない。
        const final = outputs.get(exit)?.value;
        items.push({ t, k: "answer", value: e.raw, ...(exit !== path ? { used: false } : final === undefined ? {} : { used: Bun.deepEquals(final, e.raw) }) });
      } else {
        const [only] = live;
        // 下の subtask の running で、持ち主が分かれば付け直す
        const who = live.length === 1 && only !== undefined && sole.has(only) ? { sub: only } : live.length > 0 ? ("unsure" as const) : ("ai" as const);
        items.push({ t, k: "tool", name, line: call.line, who });
      }
    } else if (e.k === "failed") items.push({ t, k: "fail", text: e.output });
    else if (e.k === "said") items.push({ t, k: "say", text: e.text });
    else if (e.k === "warning") items.push({ t, k: "warning", code: e.code, message: e.message });
    else if (e.status === "started") {
      if (!live.includes(e.id)) live.push(e.id);
    } else if (e.status === "running") {
      // サブエージェントが直前に呼んだツールの名前が来る。直前のツールの呼び出しが同じ名前なら、その持ち主はこのサブエージェント
      const last = items.findLast((item) => item.k === "tool");
      if (e.last !== undefined && last?.k === "tool" && last.name === e.last && typeof last.who === "string") last.who = { sub: e.id };
    } else {
      const at = live.indexOf(e.id);
      if (at >= 0) live.splice(at, 1);
      const text = e.summary;
      // サブエージェントの返事は、記録に 2 度入る（頼んだ AI の発言と、ここ）。発言の側を消し、ここで 1 度だけ出す
      const twice = items.findLastIndex((item) => item.k === "say" && item.text === text);
      if (twice >= 0) items.splice(twice, 1);
      items.push({ t, k: "reply", id: e.id, text });
    }
  }

  // 記録の無い長い間を、1 行にする。
  const quiet = (step: Step): Step => {
    if (step.kind !== "agent") return step;
    const out: Item[] = [];
    let prev: number | undefined;
    for (const item of [...step.items, ...("to" in step ? [{ t: step.to, k: "end" as const }] : [])]) {
      if (prev !== undefined && item.t - prev > QUIET) out.push({ t: prev + 1, k: "wait", d: item.t - prev });
      prev = item.t;
      if (item.k !== "end") out.push(item);
    }
    return { ...step, items: out };
  };
  return { workflow: run.workflow_name, status: run.status, started, total, cost, failure, steps: slots.map((slot) => quiet(slot.step)) };
}

// 値の記号 1 つの中身。文字の値は、JSON として読めて形があれば形のある値に、ほかは文のまま。文字でない値は、形のある値。value は、文字の値を JSON として読んだ物（読んだ物があれば渡す）。
function shaped(ref: string, got: unknown, value = typeof got === "string" ? parse(got) : undefined): Piece {
  if (typeof got !== "string") return { ref, value: got };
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
