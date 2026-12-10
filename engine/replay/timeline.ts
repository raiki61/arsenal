// 実行の再生の、ステップごとの出来事の並び（timeline）。Archon の実行の記録を、流れの図の箱（ワークフローのノード）ごとに、時刻の順に並べ直す。足した訳と外す条件は、replay.ts の頭にある。
// 読む物は 2 つ: Archon の実行の要約と記録を、読む所（archon.ts）で形を確かめて読んだ物（Run と Row。AI のツールの名前と引数は、claude.ts で読み替える）と、
// 流れの図が今の定義から組んだ図（箱ごとの、記録のノードと、AI に渡す文。engine/figure/figure.ts の Work）。Archon の出力の字は、ここでは読まない。
// 定義の YAML は、ここでは読まない（読み方と、文の中の記号の切り方は、図の側の 1 か所にだけある）。
// 文は切らない。記録の側で切れている物（Archon が出力の印 outputTruncated を立てた物）は、そのまま出して、切れていると印を付ける。
// AI に実際に渡った文は、Archon の記録に残らないので、図が付けた文の記号に、実行の記録の値を入れて組み直す（組み直した物だと、ページに出す）。渡されなかった入力は、定義の既定の値（default）を入れる。
// 記録から分からない物（値の無い記号、記録に無い出力、どの答えを使ったか）は、空や「使わなかった」にせず、分からないと印を付ける。
// 止める所: 定義に workflow: か loop_group: のノードがある（どちらも図の枠 figure.frames になる。記録を並べる前に止める）、記録の行が繰り返しか fan-out の中の物（loopPath、fanOutPath）、記録のノードが今の定義に無い、
// 済んだ実行で、定義のノードが記録に無い（どちらも、定義が実行の後で変わった）。実行のワークフローの定義が無い（実行の後で名前を替えたか消した）ときは、その前に図を組む所で止まる。扱えない実行を、いつどう見せるかは、方式設計書の「決めていない事項」にある。
// 止めるときは、英語の文で Stop（engine/common/stop.ts）を投げる（再生を使う人の画面に出る。開発ルールの「定義に書くこと」）。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。

import { isObj, parse } from "../common/json";
import { Stop } from "../common/stop";
import { type Chunk, type Figure, type Work, workflowFile } from "../figure/figure";
import { RETURNS } from "../figure/stage";
import type { Event, Row, Run, RunNode } from "./archon";
import { claude } from "./claude";

// 実行の状態（終わった、失敗した、など）と、前のノードの会話を続けた AI のノードの会話の始まり方（新しく始めた、続けた、続けられずに新しく始めた）。ページに出す字は、Archon の記録の字のまま。
export type Status = "pending" | "running" | "paused" | "completed" | "failed" | "cancelled";
export type Opening = "fresh" | "resumed" | "resume-failed-cold";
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
export type Resumes = { node: string; origin?: Opening };
// 図の箱 1 つ（ワークフローのノード 1 つ）の出来事。状態ごとに、持つ時刻が決まる: from は動き出した時刻（飛ばしは、飛ばされた時刻か、中のノードが動き出した時刻）、to は済んだか失敗した時刻。
// returns は、箱の出力をワークフローが返す物（返す物の札へ線がある）。
export type Step = { id: string; deps: string[]; kind: "agent" | "exec"; returns?: true; items: Item[] } & Times;
type Times =
  | { state: "waiting" } // 記録にまだ出ていない
  | { state: "running"; from: number }
  | { state: "skipped"; from: number }
  | { state: "done" | "failed"; from: number; to: number };
export type Timeline = { workflow: string; status: Status; started: string; total: number; cost?: number; failure?: string; steps: Step[] };

const QUIET = 15000; // AI のステップで、記録がこれより長く無い間は、1 行の「記録なし」にする

const CHANGED_AFTER = "the definition changed after the run";
// 図の箱 1 つの、いまの出来事と状態。状態が替わったら、step を替える
type Slot = { step: Step };
// 記録のノード 1 つの持ち主: 属する図の箱と、そのノードと、箱の済みと出力を決めるノード（exit）
type Owner = { slot: Slot; node: Work["nodes"][number]; exit: string };
// ノードの出力を、1 度だけ読んだ形。text は全文、value は JSON として読んだ値（読めなければ undefined）、truncated は記録の側で切れた印
type Output = NonNullable<RunNode["output"]> & { value: unknown };
// サブエージェントの持ち主を決めるのに持つ物。calls は、記録のノードごとの、動いているサブエージェント（頼みの呼び出しの id）。
// sole は、返るまで、頼んだ AI が待つサブエージェント。その間のツールの呼び出しは、そのサブエージェントの物
type Subs = { calls: Map<string, string[]>; sole: Set<string> };
// 記録を並べる間に持つ物。starts は、記録のノードごとの、始まった回数
type Pass = { start: number; owner: Map<string, Owner>; outputs: Map<string, Output>; fill: (chunk: Chunk) => Piece; starts: Map<string, number>; subs: Subs; file: string };

export function timeline(figure: Figure, run: Run, rows: Row[]): Timeline {
  const { slots, owner } = slotsOf(figure, run.workflow_name);
  const outputs = new Map(run.nodes.flatMap((node): [string, Output][] => (node.output === undefined ? [] : [[node.nodeId, { ...node.output, value: parse(node.output.text) }]])));
  // 始まりの時刻は、記録の最初の行（readRows が、workflow_start で始まることを確かめている）
  const started = rows[0].ts;
  const pass: Pass = { start: Date.parse(started), owner, outputs, fill: filler(run, outputs), starts: new Map(), subs: { calls: new Map(), sole: new Set() }, file: workflowFile(run.workflow_name) };
  let total = 0;
  let cost: number | undefined;
  let failure: string | undefined;
  const named = new Set(run.nodes.map((node) => node.nodeId)); // 記録（行か、実行の要約のノード）が名指したノード
  for (const row of rows) {
    const t = Date.parse(row.ts) - pass.start;
    total = Math.max(total, t);
    if (row.type === "workflow_complete") cost = row.cost_usd;
    if (row.type === "workflow_error") failure = row.error;
    if (row.step === undefined) continue;
    place(pass, row, row.step, t);
    named.add(row.step);
  }
  // 済んだ実行では、定義のノードはどれも、動いたか飛ばされたかで記録に残る。どちらにも無いノードは、実行の後で足された物（取り込んだステップの中に足されたノードも。箱で見ると、足された返すノードを待って、箱が済まないままになる）
  if (run.status === "completed")
    for (const name of owner.keys()) if (!named.has(name)) throw new Stop(`the current definition (${pass.file}) has node ${name}, which the run's records do not name; ${CHANGED_AFTER}`);
  return { workflow: run.workflow_name, status: run.status, started, total, cost, failure, steps: slots.map((slot) => quiet(slot.step)) };
}

// 図の箱ごとの入れ物（定義の順）と、記録のノードの名前ごとの持ち主。図に枠（呼んだワークフローか繰り返し）があれば、記録を並べる前に止める
function slotsOf(figure: Figure, workflow: string): { slots: Slot[]; owner: Map<string, Owner> } {
  const frame = figure.frames[0];
  if (frame !== undefined) {
    const what = frame.kind === "loop" ? "repeats its nodes in a loop" : "calls another workflow";
    throw new Stop(`${workflow}: node ${frame.id} ${what}; replaying a run with such a node is not supported yet`);
  }
  const slots: Slot[] = [];
  const owner = new Map<string, Owner>();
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
  return { slots, owner };
}

// 図が付けた文の記号を、実行の値で埋める物
function filler(run: Run, outputs: Map<string, Output>): (chunk: Chunk) => Piece {
  return (chunk) => {
    if ("text" in chunk) return chunk;
    const { ref } = chunk;
    if ("node" in chunk) return fromOutput(outputs.get(chunk.node), ref, chunk.path);
    if (chunk.input !== undefined) {
      if (run.inputs === undefined) return { ref, missing: true }; // 記録に渡した入力が無ければ、渡されたかも分からない
      if (Object.hasOwn(run.inputs, chunk.input)) return shaped(ref, run.inputs[chunk.input]);
    }
    return chunk.value !== undefined ? shaped(ref, chunk.value) : { ref, missing: true };
  };
}

// ノードの出力（found）から、記号の値を引く。path は、出力の JSON の中の欄の道
function fromOutput(found: Output | undefined, ref: string, path: string[]): Piece {
  if (found === undefined) return { ref, missing: true };
  const { text, value, ...cut } = found;
  if (path.length === 0) return { ref, ...textOrValue(text, value), ...cut };
  let got = value;
  for (const field of path) got = isObj(got) ? got[field] : undefined;
  return got === undefined ? { ref, missing: true, ...cut } : { ...shaped(ref, got), ...cut };
}

// 箱の状態を替える。出来事の並び（items）は、同じ物を引き継ぐ
function change(slot: Slot, next: Exclude<Times, { state: "waiting" }>) {
  const { id, deps, kind, returns, items } = slot.step;
  slot.step = { id, deps, kind, ...(returns === undefined ? {} : { returns }), items, ...next };
}

// 記録のノード name の行 1 つを、その箱に並べる。t は、実行の始まりからの時刻
function place(pass: Pass, row: Row, name: string, t: number) {
  const at = pass.owner.get(name);
  if (at === undefined) throw new Stop(`the run's records name node ${name}, which the current definition (${pass.file}) does not have; ${CHANGED_AFTER}`);
  if (row.nested) throw new Stop(`node ${name} ran in a loop or a fan-out; replaying those is not supported yet`);
  const { slot, exit } = at;
  const { step } = slot;
  const { items } = step;
  const from = step.state === "waiting" ? t : step.from;
  if (row.type === "node_start") begin(pass, at, row, name, t, from);
  else if (row.type === "node_complete") complete(at, name, t, from);
  else if (row.type === "node_error") {
    change(slot, { state: "failed", from, to: t });
    items.push({ t, k: "error", node: name, ...(row.error === undefined ? {} : { error: row.error }) });
  } else if (row.type === "node_skipped") skip(at, row, name, t, from);
  else if (row.type === "exec_output" && name === exit) items.push(scriptOutput(pass.outputs.get(name), t));
  else if (row.event !== undefined) aiEvent(pass, name, exit, row.event, t, items);
}

// 記録のノードが済んだ。取り込んだステップは、返すノードが済んだときに済む（部品を並べるノードが済んでも、まだ動いている）
function complete({ slot, exit }: Owner, name: string, t: number, from: number) {
  if (name === exit) change(slot, { state: slot.step.state === "failed" ? "failed" : "done", from, to: t });
}

// 記録のノードが飛ばされた。待っている箱か、中のノードが済んだ後に、返すノードが飛ばされた箱を、飛ばしにする
function skip({ slot, exit }: Owner, row: Row, name: string, t: number, from: number) {
  const { state, items } = slot.step;
  if (state === "waiting" || (name === exit && state === "running")) {
    change(slot, { state: "skipped", from });
    items.push({ t, k: "skipped", cause: row.cause ?? null });
  }
}

// スクリプトの出力。記録の行では末尾だけに切れている（Archon の文書 guides/script-nodes.md）ので、実行の要約の全文（found）から作る
function scriptOutput(found: Output | undefined, t: number): Item {
  if (found === undefined) return { t, k: "out", missing: true };
  const { text, value, ...cut } = found;
  return { t, k: "out", ...textOrValue(text, value), ...cut };
}

// 記録のノードが動き出した: やり直しなら回を書き、AI のノードなら、渡した文を組み直して並べる
function begin(pass: Pass, at: Owner, row: Row, name: string, t: number, from: number) {
  change(at.slot, { state: "running", from });
  const { items } = at.slot.step;
  const count = (pass.starts.get(name) ?? 0) + 1;
  pass.starts.set(name, count);
  if (count > 1) items.push({ t, k: "round", node: name, attempt: count });
  const { ai } = at.node;
  if (ai === undefined) return;
  const resumes = ai.resumes === undefined ? {} : { resumes: { node: ai.resumes, ...(row.origin === undefined ? {} : { origin: row.origin }) } };
  if (ai.system !== undefined) items.push({ t, k: "system", parts: ai.system.map(pass.fill), ...resumes });
  items.push({ t, k: "prompt", parts: ai.prompt.map(pass.fill), ...resumes });
}

// AI のツールの出来事 1 つを、箱の出来事にする。path は記録のノード、exit は、その箱の出力を決めるノード
function aiEvent(pass: Pass, path: string, exit: string, e: Event, t: number, items: Item[]) {
  const live = pass.subs.calls.get(path) ?? [];
  pass.subs.calls.set(path, live);
  if (e.k === "call") aiCall(pass, path, exit, e, t, items, live);
  else if (e.k === "failed") items.push({ t, k: "fail", text: e.output });
  else if (e.k === "said") items.push({ t, k: "say", text: e.text });
  else if (e.k === "warning") items.push({ t, k: "warning", code: e.code, message: e.message });
  else subEvent(e, t, items, live);
}

// ツールの呼び出し 1 つ。ツールの名前と引数は、AI ごとの読み替え（claude）を通して読む
function aiCall(pass: Pass, path: string, exit: string, e: Extract<Event, { k: "call" }>, t: number, items: Item[], live: string[]) {
  const { id, name } = e;
  const call = claude(name, e.raw);
  if (call.k === "ask") {
    if (call.waits) pass.subs.sole.add(id);
    items.push({ t, k: "ask", id, to: call.to, ...(call.type === undefined ? {} : { type: call.type }), text: call.text });
  } else if (call.k === "skill") items.push({ t, k: "skill", name: call.name, text: call.text });
  else if (call.k === "answer") {
    // 箱が渡すのは、exit のノードの出力（実行の要約）。exit より前のノードの答えは、使われない。exit の答えは、その出力と同じ物を使った物にする。出力が JSON として読めなければ（切れた出力など）、どの答えを使ったかは決められない。
    const final = pass.outputs.get(exit)?.value;
    items.push({ t, k: "answer", value: e.raw, ...(exit !== path ? { used: false } : final === undefined ? {} : { used: Bun.deepEquals(final, e.raw) }) });
  } else {
    // 下の subtask の running で、持ち主が分かれば付け直す
    items.push({ t, k: "tool", name, line: call.line, who: caller(pass, live) });
  }
}

// ツールの呼び出しの、呼んだ者。live は、その記録のノードの、動いているサブエージェント
function caller(pass: Pass, live: string[]): Extract<Item, { k: "tool" }>["who"] {
  const [only] = live;
  return live.length === 1 && only !== undefined && pass.subs.sole.has(only) ? { sub: only } : live.length > 0 ? "unsure" : "ai";
}

// サブエージェントの出来事 1 つ。live は、その記録のノードの、動いているサブエージェント
function subEvent(e: Extract<Event, { k: "sub" }>, t: number, items: Item[], live: string[]) {
  if (e.status === "started") {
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
function quiet(step: Step): Step {
  if (step.kind !== "agent") return step;
  const out: Item[] = [];
  let prev: number | undefined;
  for (const item of [...step.items, ...("to" in step ? [{ t: step.to, k: "end" as const }] : [])]) {
    if (prev !== undefined && item.t - prev > QUIET) out.push({ t: prev + 1, k: "wait", d: item.t - prev });
    prev = item.t;
    if (item.k !== "end") out.push(item);
  }
  return { ...step, items: out };
}

// 値の記号 1 つの中身。文字の値は、JSON として読んで textOrValue で分ける。文字でない値は、形のある値。
function shaped(ref: string, got: unknown): Piece {
  return typeof got === "string" ? { ref, ...textOrValue(got, parse(got)) } : { ref, value: got };
}
// 記録の字 1 つ（Got の値の所）。JSON として読めて形があれば（value が、字を JSON として読んだ物で、物か並び）形のある値に、ほかは文のまま。値の記号と、スクリプトの出力が使う。
function textOrValue(text: string, value: unknown): { text: string } | { value: unknown } {
  return isObj(value) || Array.isArray(value) ? { value } : { text };
}
