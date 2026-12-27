// 実行の再生の、ステップごとの出来事の並び（timeline）。Archon の実行の記録を、流れの図の箱（ワークフローのノード）ごとに、時刻の順に並べ直す。足した訳と外す条件は、replay.ts の頭にある。
// 読む物は 2 つ: Archon の実行の要約と記録を、読む所（archon.ts）で形を確かめて読んだ物（Run と Row。AI のツールの名前と引数は、claude.ts で読み替える）と、
// 流れの図が今の定義から組んだ図（箱ごとの、記録のノードと、AI に渡す文。engine/figure/figure.ts の Work）。Archon の出力の字は、ここでは読まない。
// 定義の YAML は、ここでは読まない（読み方と、文の中の記号の切り方は、図の側の 1 か所にだけある）。
// 文は切らない。記録の側で切れている物（Archon が出力の印 outputTruncated を立てた物）は、そのまま出して、切れていると印を付ける。
// AI に実際に渡った文は、Archon の記録に残らないので、図が付けた文の記号に、実行の記録の値を入れて組み直す（組み直した物だと、ページに出す）。渡されなかった入力は、定義の既定の値（default）を入れる。
// 記録から分からない物（値の無い記号、記録に無い出力、どの答えを使ったか）は、空や「使わなかった」にせず、分からないと印を付ける。
// 繰り返し（loop_group:）の中のノードは、図の枠の中の箱に、全部の回の出来事を時刻の順に並べ、回が替わる所に、何回めかの区切りを、回の後に抜ける条件の確かめを入れる
// （回ごとの箱は作らない。訳は、方式設計書の「実行の再生」）。箱の状態は、最初の回で動き出してから、最後の回で済むまで、動いている。
// 回の中の文と出力は、その回の値（実行の要約の、回ごとのノードの出力）で組み直す。前の回を指す記号（$LOOP_PREV）は、前の回の値で、1 回めは空の字（Archon の文書 guides/loop-nodes.md）。
// 回は、回の道（外の繰り返しから順の、繰り返しと何回めかの並び。Archon の記録の loopPath と loop_rounds の loop_group_path）で表し、道の長さを決めずに鍵にする。繰り返しの中の繰り返しも同じ形で読む（深さで分けない）。
// 前の回を指す記号は、いちばん内の繰り返しの前の回で、外の繰り返しの回が替わると 1 回めに戻る（検証 47）。
// 繰り返しのノード自身の行は、飛ばしと失敗だけを、中の箱に並べる。
// ほかのワークフローを呼んだノード（workflow:）の枠の中の箱には、呼んだ先の実行（子の実行。fan_out なら項目ごとに 1 つ）の記録を、繰り返しの回と同じ形で並べる: 子の実行の k 番めを、枠の k 回めとし、
// 子の実行の記録のノードの名前に <枠の id>. を、回の道の頭に枠と k を付けて、親の記録と時刻の順に混ぜる（merge）。回の区切りには、子の実行の ID を添える。子の実行の始まりと終わりの行は、親の物でないので混ぜない（費用は、親の実行の合計に子の分が入っている。Archon の文書 reference/workflow-language.md の「Cost roll-up」）。
// 子の実行の中の AI に渡った文は、その子の実行の入力で組み直す。子の実行が 1 つも無かった枠（fan_out の項目が空）は、中の箱を飛ばしにする。
// 子の実行がさらにほかのワークフローを呼んでいれば、先に子の中で同じく混ぜてから、親に混ぜる。何段でも同じ形で、回の道が 1 つずつ長くなる。
// 止める所: 呼んだワークフローの枠の子の実行が渡されていない（refuse。記録を並べる前に止める）、記録の行が fan-out の中の物（fanOutPath。取り込んだ段の fan_out）、記録のノードか、抜ける条件の確かめの行の繰り返しが、今の定義に無い、
// 済んだ実行で、定義のノードが記録に無い（どちらも、定義が実行の後で変わった）。実行のワークフローの定義が無い（実行の後で名前を替えたか消した）ときは、その前に図を組む所で止まる。扱えない実行を、いつどう見せるかは、方式設計書の「決めていない事項」にある。
// 止めるときは、英語の文で Stop（engine/common/stop.ts）を投げる（再生を使う人の画面に出る。開発ルールの「定義に書くこと」）。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。

import { isObj, parse } from "../common/json";
import { Stop } from "../common/stop";
import { type Chunk, type Figure, type Work, workflowFile } from "../figure/figure";
import { inside, RETURNS } from "../figure/stage";
import { type Event, type Loop, nameOf, type Row, type Run, type RunNode } from "./archon";
import { claude } from "./claude";

// 実行の状態（終わった、失敗した、など）と、前のノードの会話を続けた AI のノードの会話の始まり方（新しく始めた、続けた、続けられずに新しく始めた）。ページに出す字は、Archon の記録の字のまま。
export type Status = "pending" | "running" | "paused" | "completed" | "failed" | "cancelled";
export type Opening = "fresh" | "resumed" | "resume-failed-cold";
// 記録から引いた値。JSON として読めて形のある物は value、ほかは文のまま text。truncated は、記録の側で切れた物。
type Got = ({ text: string } | { value: unknown }) & { truncated?: true };
// 組み直した文の、ひと続き。ref の無い物は、定義に書いた字。ref は、定義に書いた記号（$collect.output など）で、記録から値を引けた物と、引けなかった物（missing）がある。
// 切れた出力から欄を引けなかった物は、missing と truncated の両方を持つ。
export type Piece = { text: string } | ({ ref: string } & (Got | { missing: true; truncated?: true }));
// 答えか出力が、枠のどの回の物か。箱を囲む枠の、外から順の、何回めか（1 から）。枠の外の箱の物は、持たない。
// 回の区切り（iteration）からは引かない: 外の枠の回が並んで動くと（fan_out）、前の回の出力が、次の回の区切りの後に出ることがある
export type Rounds = number[];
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
  | { k: "answer"; value: unknown; used?: boolean; rounds?: Rounds }
  | ({ k: "out"; rounds?: Rounds } & (Got | { missing: true })) // スクリプトの出力。missing は、実行の要約に出力が無い物
  | { k: "error"; node: string; error?: string } // ノードの失敗。node は記録のノードの名前、error は失敗の訳（記録に無ければ省く）
  | { k: "skipped"; cause: unknown } // 飛ばし。cause は、記録にある飛ばした訳のまま
  | { k: "warning"; code: string; message: string } // AI のツールの注意
  | { k: "fail"; text: string } // ツールの失敗
  | { k: "round"; node: string; attempt: number } // やり直し。attempt は、何回めか
  | { k: "iteration"; loop: string; n: number; run?: string } // 枠の回の始まり。loop は枠の名札（入れ子なら、外の枠の id と回を前に付ける。下の label）、n は何回めか（1 から）、run は、呼んだワークフローの枠なら、その回の子の実行の ID
  | { k: "until"; loop: string; n: number; exit?: number } // 繰り返しの n 回めの後の、抜ける条件（until_bash）の確かめ。loop は繰り返しの名札（iteration と同じ）、exit は終了コード（0 で抜ける）。記録に無ければ省く
  | { k: "wait"; d: number } // 記録の無い間（QUIET より長い物）
);
// 前のノードの会話を分岐して続けた AI のノードの、続けた元。node は、定義（context: { resume: <ノード> }）が指す元のノードの記録の名前、origin は、記録の会話の始まり方（Row の origin。記録に無ければ省く）。
export type Resumes = { node: string; origin?: Opening };
// 図の箱 1 つ（ワークフローのノード 1 つ）の出来事。状態ごとに、持つ時刻が決まる: from は動き出した時刻（飛ばしは、飛ばされた時刻か、中のノードが動き出した時刻）、to は済んだか失敗した時刻。
// returns は、箱の出力をワークフローが返す物（返す物の札へ線がある）。loop は、枠（繰り返しか、呼んだワークフロー）の中の箱の、いちばん内の枠の id（図の枠の id と同じ）。
// called は、箱を囲む枠のうち、呼んだワークフローの枠の id（無ければ省く）。繰り返しの回と子の実行は、どちらも枠の回として並ぶが、枠の外へ渡る物が違う（繰り返しは最後の回の物、呼んだワークフローは子の実行の全部の物）ので、分けて持つ。
export type Step = { id: string; deps: string[]; kind: "agent" | "exec"; returns?: true; loop?: string; called?: string[]; items: Item[] } & Times;
type Times =
  | { state: "waiting" } // 記録にまだ出ていない
  | { state: "running"; from: number }
  | { state: "skipped"; from: number }
  | { state: "done" | "failed"; from: number; to: number };
export type Timeline = { workflow: string; status: Status; started: string; total: number; cost?: number; failure?: string; steps: Step[] };

const QUIET = 15000; // AI のステップで、記録がこれより長く無い間は、1 行の「記録なし」にする

const CHANGED_AFTER = "the definition changed after the run";
// 図の箱 1 つの、いまの出来事と状態。状態が替わったら、step を替える。iteration は、繰り返しの中の箱の、いま並べている回の道の鍵（keyOf）
type Slot = { step: Step; iteration?: string };
// 回の道。繰り返しの外は空
type Path = Loop[];
// 回の道の、繰り返しの記録の名前（外の枠の id から順に . でつないだ物。例: 枠 a の中の枠 b は a.b）と、回まで含めた鍵と、ページに出す名札（外の枠は回も付ける: a 2 / b）
const keyOf = (path: Path) => path.map((l) => `${l.group} ${l.iteration}`).join("/");
const label = (path: Path) => [...path.slice(0, -1).map((l) => `${l.group} ${l.iteration}`), path.at(-1)?.group ?? ""].join(" / ");
const roundsOf = (path: Path | undefined): { rounds?: Rounds } => (path === undefined ? {} : { rounds: path.map((l) => l.iteration) });
// 記録のノード 1 つの持ち主: 属する図の箱と、そのノードと、箱の済みと出力を決めるノード（exit）。loop は、繰り返しの中のノードの、いちばん内の繰り返しの記録の名前（外から順の id を . でつなぐ）
type Owner = { slot: Slot; node: Work["nodes"][number]; exit: string; loop?: string };
// ノードの出力を、1 度だけ読んだ形。text は全文、value は JSON として読んだ値（読めなければ undefined）、truncated は記録の側で切れた印
type Output = NonNullable<RunNode["output"]> & { value: unknown };
// サブエージェントの持ち主を決めるのに持つ物。calls は、記録のノードごとの、動いているサブエージェント（頼みの呼び出しの id）。
// sole は、返るまで、頼んだ AI が待つサブエージェント。その間のツールの呼び出しは、そのサブエージェントの物
type Subs = { calls: Map<string, string[]>; sole: Set<string> };
// 記録を並べる間に持つ物。starts は、記録のノードの、繰り返しの回ごとの、始まった回数。outputOf は、ノードの出力（繰り返しの中のノードは、回 at の物）。
// loops は、繰り返しの記録の名前ごとの、中の箱（中の繰り返しの中の箱も。定義の順）
type Pass = {
  start: number;
  owner: Map<string, Owner>;
  outputOf: (name: string, at?: Path) => Output | undefined;
  fill: (chunk: Chunk, at?: Path) => Piece;
  starts: Map<string, number>;
  subs: Subs;
  file: string;
  loops: Map<string, Slot[]>;
  runs: Map<string, string>; // 呼んだワークフローの枠の回の道の鍵（keyOf）ごとの、子の実行の ID
};

// 呼んだワークフローの枠の、子の実行（項目の順）。キーは、呼んだ実行から見た、図の枠の id。calls は、その子の実行がさらに呼んだ枠の、子の実行（呼んでいなければ省ける）
export type Calls = Map<string, { run: Run; rows: Row[]; id: string; calls?: Calls }[]>;

export function timeline(figure: Figure, parent: Run, parentRows: Row[], calls: Calls = new Map()): Timeline {
  const { slots, owner, loops } = slotsOf(figure, parent.workflow_name, calls);
  const { run, rows, given, runs } = merge(parent, parentRows, calls);
  // 回の道のうち、いちばん内の、呼んだワークフローの枠の回の、子の実行の入力。呼んだ枠の外なら、親の実行の入力
  const inputs = (at: Path = []) => {
    const key = at.map((_, i) => keyOf(at.slice(0, at.length - i))).find((key) => given.has(key));
    return key === undefined ? run.inputs : given.get(key);
  };
  const outputOf = outputsOf(run, owner);
  // 始まりの時刻は、記録の最初の行（readRows が、workflow_start で始まることを確かめている）
  const started = rows[0].ts;
  const pass: Pass = {
    start: Date.parse(started),
    owner,
    outputOf,
    fill: filler(inputs, outputOf),
    starts: new Map(),
    subs: { calls: new Map(), sole: new Set() },
    file: workflowFile(run.workflow_name),
    loops,
    runs,
  };
  let total = 0;
  let cost: number | undefined;
  let failure: string | undefined;
  for (const row of rows) {
    const t = Date.parse(row.ts) - pass.start;
    total = Math.max(total, t);
    if (row.type === "workflow_complete") cost = row.cost_usd;
    if (row.type === "workflow_error") failure = row.error;
    if (row.step !== undefined) place(pass, row, row.step, t);
  }
  // 済んだ実行では、定義のノードはどれも、動いたか飛ばされたかで記録に残る。どちらにも無いノードは、実行の後で足された物（取り込んだステップの中に足されたノードも。箱で見ると、足された返すノードを待って、箱が済まないままになる）
  if (run.status === "completed") {
    const named = namedIn(run, rows, owner);
    for (const name of owner.keys()) if (!named.has(name)) throw new Stop(`the current definition (${pass.file}) has node ${name}, which the run's records do not name; ${CHANGED_AFTER}`);
  }
  return { workflow: run.workflow_name, status: run.status, started, total, cost, failure, steps: slots.map((slot) => quiet(slot.step)) };
}

// 呼んだワークフローの枠の子の実行を、親の実行の要約と記録に、枠の回として混ぜる（頭のコメント）。返すのは、混ぜた要約と記録と、回の道の鍵ごとの、子の実行の入力（given）と ID（runs）。
function merge(parent: Run, parentRows: Row[], calls: Calls): { run: Run; rows: Row[]; given: Map<string, Run["inputs"]>; runs: Map<string, string> } {
  const rounds = [...parent.rounds];
  const rows = [...parentRows];
  const given = new Map<string, Run["inputs"]>();
  const runs = new Map<string, string>();
  for (const [frame, children] of calls) {
    const name = recorded(frame);
    if (children.length === 0) {
      // 子の実行が無い（fan_out の項目が空）。枠のノードが済んだ時刻に、枠を飛ばした行を足す（中の箱が飛ばしになる）
      const done = parentRows.find((row) => row.step === name && row.type === "node_complete");
      if (done !== undefined) rows.push({ type: "node_skipped", ts: done.ts, step: name, cause: "the fan-out had no items, so no child run started", loop: [], fanOut: false });
    }
    children.forEach(({ id, ...called }, i) => {
      const child = merge(called.run, called.rows, called.calls ?? new Map());
      const round = { group: name, iteration: i + 1 };
      const key = keyOf([round]);
      given.set(key, child.run.inputs);
      runs.set(key, id);
      for (const [inner, input] of child.given) given.set(`${key}/${inner}`, input);
      for (const [inner, run] of child.runs) runs.set(`${key}/${inner}`, run);
      const at = under(round, child.run, child.rows);
      rounds.push(...at.rounds);
      rows.push(...at.rows);
    });
  }
  // 時刻の順に並べる（同じ時刻は、元の順のまま。始まりの行は、親の最初の行のまま）
  const sorted = rows.map((row, i) => ({ row, i, t: Date.parse(row.ts) })).sort((a, b) => a.t - b.t || a.i - b.i);
  return { run: { ...parent, rounds }, rows: sorted.map((s) => s.row), given, runs };
}

// 子の実行の要約と記録を、枠の回 round の物にする: ノードの名前に枠の名前を、回の道の頭に round を付け、子の実行の始まりと終わりの行を除く
function under(round: Loop, run: Run, rows: Row[]): { rounds: Run["rounds"]; rows: Row[] } {
  const prefix = (node: string) => `${round.group}.${node}`;
  const rounds = [{ path: [], nodes: run.nodes }, ...run.rounds].map(({ path, nodes }) => ({ path: [round, ...path], nodes: nodes.map((node) => ({ ...node, nodeId: prefix(node.nodeId) })) }));
  const own = rows.filter((row) => row.type !== "workflow_start" && row.type !== "workflow_complete" && row.type !== "workflow_error");
  return { rounds, rows: own.map((row) => ({ ...row, ...(row.step === undefined ? {} : { step: prefix(row.step) }), loop: [round, ...row.loop] })) };
}

// 記録（行か、実行の要約のノード）が名指したノード。飛ばされた繰り返しの中のノードは、記録に名前が出ないので、繰り返しが飛ばされたら名指した物にする
function namedIn(run: Run, rows: Row[], owner: Map<string, Owner>): Set<string> {
  const named = new Set(run.nodes.map((node) => node.nodeId));
  for (const row of rows) if (row.step !== undefined) named.add(row.step);
  const skipped = new Set(rows.flatMap((row) => (row.type === "node_skipped" && row.step !== undefined ? [row.step] : [])));
  for (const [name, at] of owner) if (at.loop !== undefined && outward(at.loop, ".").some((loop) => skipped.has(loop))) named.add(name);
  return named;
}

// ノードの出力を引く物。繰り返しの中のノードの出力は、回の道 at のうち、そのノードの繰り返しまでの道の回の出力から引く（実行の要約の nodes は、最後の回の物だけ）。
// 道が、そのノードの繰り返しを通らなければ（繰り返しの外から読む物）、ほかのノードと同じく、実行の要約の nodes から
function outputsOf(run: Run, owner: Map<string, Owner>): Pass["outputOf"] {
  const read = (nodes: RunNode[]) => new Map(nodes.flatMap((node): [string, Output][] => (node.output === undefined ? [] : [[node.nodeId, { ...node.output, value: parse(node.output.text) }]])));
  const outputs = read(run.nodes);
  const rounds = new Map(run.rounds.map((round) => [keyOf(round.path), read(round.nodes)]));
  return (name, at) => {
    const loop = owner.get(name)?.loop;
    const path = at?.slice(0, loop?.split(".").length);
    return loop !== undefined && path !== undefined && nameOf(path) === loop ? rounds.get(keyOf(path))?.get(name) : outputs.get(name);
  };
}

// 呼んだワークフローの枠 id の子の実行が渡されているか。ほかの枠の中の枠は、囲む枠の子の実行のどれにも渡されていれば（囲む枠が動かず、子の実行が無いときも）渡されている
function has(calls: Calls, id: string): boolean {
  if (calls.has(id)) return true;
  const outer = [...calls].find(([frame]) => id.startsWith(`${frame}/`));
  return outer?.[1].every((child) => has(child.calls ?? new Map(), id.slice(outer[0].length + 1))) ?? false;
}

// 呼んだワークフローの枠で、子の実行が渡されていない物と、中の箱が、動かしたときの形（Work）を 1 つも持たない枠は、記録を結べないので、記録を並べる前に止める
function refuse(figure: Figure, workflow: string, calls: Calls) {
  const known = new Set(figure.boxes.flatMap((box) => (box.work?.loop === undefined ? [] : outward(box.work.loop))));
  for (const frame of figure.frames) {
    const what =
      frame.kind === "workflow" && !has(calls, frame.id)
        ? "calls another workflow whose child runs the replay was not given"
        : known.has(frame.id)
          ? undefined
          : `is a ${frame.kind === "workflow" ? "call" : "loop"} whose steps the replay cannot bind to the run's records`;
    if (what !== undefined) throw new Stop(`${workflow}: node ${frame.id} ${what}; replaying a run with such a node is not supported yet`);
  }
}
// 箱か枠の id と、それを囲む枠の id（内から外へ）。枠の id は / で（入れ子なら <外の id>/<内の id>）、記録に出る名前は . でつなぐ
function outward(id: string, by: "/" | "." = "/"): string[] {
  const parts = id.split(by);
  return parts.map((_, i) => parts.slice(0, parts.length - i).join(by));
}
// 繰り返しの枠の id の、記録に出る名前
const recorded = (frame: string) => frame.replaceAll("/", ".");

// 図の箱ごとの入れ物（定義の順）と、記録のノードの名前ごとの持ち主と、繰り返しの名前（外の繰り返しから順の id を . でつないだ物）ごとの中の箱
function slotsOf(figure: Figure, workflow: string, calls: Calls): { slots: Slot[]; owner: Map<string, Owner>; loops: Map<string, Slot[]> } {
  refuse(figure, workflow, calls);
  const slots: Slot[] = [];
  const owner = new Map<string, Owner>();
  const loops = new Map(figure.frames.map((frame): [string, Slot[]] => [recorded(frame.id), []]));
  // ワークフローのノードの箱（入口と返す物の札は、work を持たない）
  const works = new Set(figure.boxes.flatMap((box) => (box.work === undefined ? [] : [box.id])));
  const deps = depsOf(figure, works);
  for (const box of figure.boxes) {
    if (box.work === undefined) continue;
    const { exit, nodes, loop } = box.work;
    const slot = { step: stepOf(figure, box.id, deps(box.id), nodes, loop) };
    slots.push(slot);
    // 箱は、いちばん内の繰り返しと、それを囲む繰り返しの全部の中の箱にする（外の繰り返しの飛ばしと、抜ける条件の確かめも、中の箱に出る）
    for (const frame of loop === undefined ? [] : outward(loop)) loops.get(recorded(frame))?.push(slot);
    const named = loop === undefined ? {} : { loop: recorded(loop) };
    for (const node of nodes) owner.set(node.name, { slot, node, exit, ...named });
  }
  return { slots, owner, loops };
}

// 箱 1 つの、まだ記録の無い出来事。種類は、中に AI のノードがあれば AI のステップ
function stepOf(figure: Figure, id: string, deps: string[], nodes: Work["nodes"], loop: string | undefined): Step {
  const returns = figure.edges.some((edge) => edge.from === id && edge.to === RETURNS) ? { returns: true as const } : {};
  const called = figure.frames.flatMap((frame) => (frame.kind === "workflow" && inside(id, frame.id) ? [frame.id] : []));
  return {
    id,
    deps,
    kind: nodes.some((node) => node.ai !== undefined) ? "agent" : "exec",
    ...returns,
    ...(loop === undefined ? {} : { loop }),
    ...(called.length === 0 ? {} : { called }),
    state: "waiting",
    items: [],
  };
}

// 箱ごとの依存: ほかの箱から入る線の元（入口の札からの線は除く）。図は、枠の外との線を枠に引くことがある（中の段は外の段を depends_on に書けない）ので、枠の中の箱と枠を、どの段でも同じく、その枠の子として見る:
// 枠から出る線は、枠の子のうち、ほかの子への線の元にならない物から出た物とし（子が枠なら、その中へ同じ事を繰り返す）、枠に入る線は、枠の子のうち、線の入らない物に入る物とする（内の枠から外の枠へ、線の入る所まで）。
// works は、ワークフローのノードの箱の id
function depsOf(figure: Figure, works: Set<string>): (box: string) => string[] {
  const parent = (id: string) => outward(id)[1];
  const nodes = [...works, ...figure.frames.map((frame) => frame.id)];
  // 子 id から、同じ枠のほかの子へ線が出るか（呼んだワークフローの枠からの線は、枠の中の箱から出る）
  const leaves = (id: string) => figure.edges.some((edge) => (edge.from === id || inside(edge.from, id)) && parent(edge.to) === parent(id));
  const ends = (from: string): string[] => (works.has(from) ? [from] : nodes.filter((id) => parent(id) === from && !leaves(id)).flatMap(ends));
  const sources = (id: string): string[] => {
    const into = figure.edges.filter((edge) => edge.to === id);
    const frame = parent(id);
    return into.length === 0 && frame !== undefined ? sources(frame) : into.flatMap((edge) => ends(edge.from));
  };
  return (box) => [...new Set(sources(box))];
}

// 図が付けた文の記号を、実行の値で埋める物。inputs は、回の道ごとの、実行に渡した入力を引く物（呼んだワークフローの枠の中は、その回の子の実行の入力）。outputOf は、ノードの出力を引く物。at は、枠の中のノードの文なら、その回の道
function filler(inputs: (at?: Path) => Run["inputs"], outputOf: Pass["outputOf"]): (chunk: Chunk, at?: Path) => Piece {
  return (chunk, at) => {
    if ("text" in chunk) return chunk;
    const { ref } = chunk;
    if ("node" in chunk) return fromNode(chunk, outputOf, at);
    if (chunk.input !== undefined) {
      const given = inputs(at);
      if (given === undefined) return { ref, missing: true }; // 記録に渡した入力が無ければ、渡されたかも分からない
      if (Object.hasOwn(given, chunk.input)) return shaped(ref, given[chunk.input]);
    }
    return chunk.value !== undefined ? shaped(ref, chunk.value) : { ref, missing: true };
  };
}

// ノードの出力を指す記号の値。at は、繰り返しの中のノードの文なら、その回の道。前の回を指す記号（prev）は、いちばん内の繰り返しの前の回の出力で、1 回めは空の字（Archon の文書 guides/loop-nodes.md の「Cross-iteration references」）。
// 前の回を指す記号で、回が分からなければ、分からないと印を付ける
function fromNode(chunk: Extract<Chunk, { node: string }>, outputOf: Pass["outputOf"], at?: Path): Piece {
  const { ref } = chunk;
  if (chunk.prev === undefined) return fromOutput(outputOf(chunk.node, at), ref, chunk.path);
  const inner = at?.at(-1);
  if (at === undefined || inner === undefined) return { ref, missing: true };
  if (inner.iteration === 1) return { ref, text: "" };
  return fromOutput(outputOf(chunk.node, [...at.slice(0, -1), { ...inner, iteration: inner.iteration - 1 }]), ref, chunk.path);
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
  const { id, deps, kind, returns, loop, called, items } = slot.step;
  slot.step = { id, deps, kind, ...(returns === undefined ? {} : { returns }), ...(loop === undefined ? {} : { loop }), ...(called === undefined ? {} : { called }), items, ...next };
}

// 記録のノード name の行 1 つを、その箱に並べる。t は、実行の始まりからの時刻
function place(pass: Pass, row: Row, name: string, t: number) {
  const loop = turn(row, name);
  const body = pass.loops.get(row.until === undefined ? name : nameOf([...row.loop, row.until]));
  if (row.until !== undefined) return until(body, row.until, row.loop, t, pass.file);
  if (body !== undefined) return group(body, row, name, t);
  const at = pass.owner.get(name);
  if (at === undefined) throw new Stop(`the run's records name node ${name}, which the current definition (${pass.file}) does not have; ${CHANGED_AFTER}`);
  const { slot, exit } = at;
  const { step } = slot;
  const { items } = step;
  const from = step.state === "waiting" ? t : step.from;
  if (row.type === "node_start") begin(pass, at, row, name, t, from, loop);
  else if (row.type === "node_complete") complete(at, name, t, from);
  else if (row.type === "node_error") fail(slot, row, name, t);
  else if (row.type === "node_skipped") skip(pass, at, row, name, t, from, loop);
  else if (row.type === "exec_output" && name === exit) items.push(scriptOutput(pass.outputOf(name, loop), t, loop));
  else if (row.event !== undefined) aiEvent(pass, name, exit, row.event, t, items, loop);
}

// 繰り返しの中の行の回の道（外の行は undefined）。fan-out の中の行は止める
function turn(row: Row, name: string): Path | undefined {
  if (row.fanOut) throw new Stop(`node ${name} ran in a fan-out; replaying those is not supported yet`);
  return row.loop.length > 0 ? row.loop : undefined;
}

// 繰り返しの抜ける条件（until_bash）を、回の後に確かめた行。繰り返しの最後の中の箱（body の最後）に並べる。outer は、その繰り返しの外の繰り返しの回の道
function until(body: Slot[] | undefined, at: NonNullable<Row["until"]>, outer: Path, t: number, file: string) {
  const slot = body?.at(-1);
  if (slot === undefined) throw new Stop(`the run's records name loop ${at.group}, which the current definition (${file}) does not have; ${CHANGED_AFTER}`);
  slot.step.items.push({ t, k: "until", loop: label([...outer, at]), n: at.iteration, ...(at.exit_code === undefined ? {} : { exit: at.exit_code }) });
}

// 繰り返しのノード自身の行。中の箱（body）に出る物だけを並べる: 飛ばされたら、待っている中の箱を飛ばしにする。
// 失敗したら、中の箱がどれも失敗していなければ（回の上限に届いたなど）、最後の中の箱に失敗を書く（中のノードの失敗では、そのノードと繰り返しの両方が失敗する。Archon の文書 reference/cli.md の workflow test の fail-node。中のノードの失敗は、その箱に出ている）。
// 始まりと済みは、中のノードの行で分かるので並べない
function group(body: Slot[], row: Row, name: string, t: number) {
  if (row.type === "node_skipped") for (const slot of body) if (slot.step.state === "waiting") skipped(slot, row, t, t);
  const last = body.at(-1);
  if (row.type === "node_error" && last !== undefined && !body.some((slot) => slot.step.state === "failed")) fail(last, row, name, t);
}

// 箱を失敗にし、失敗を並べる。name は、失敗した記録のノード
function fail(slot: Slot, row: Row, name: string, t: number) {
  const { step } = slot;
  change(slot, { state: "failed", from: step.state === "waiting" ? t : step.from, to: t });
  slot.step.items.push({ t, k: "error", node: name, ...(row.error === undefined ? {} : { error: row.error }) });
}

// 箱を飛ばしにし、飛ばした訳を並べる。from は、箱が動き出した時刻（まだなら t）
function skipped(slot: Slot, row: Row, t: number, from: number) {
  change(slot, { state: "skipped", from });
  slot.step.items.push({ t, k: "skipped", cause: row.cause ?? null });
}

// 繰り返しの中の箱で、回の道 loop の出来事を並べ始める。並べている回と違えば（外の繰り返しの回が替わったときも）、回の区切りを入れる
function divide(pass: Pass, slot: Slot, loop: Path, t: number) {
  const key = keyOf(loop);
  if (slot.iteration === key) return;
  slot.iteration = key;
  const run = pass.runs.get(key);
  slot.step.items.push({ t, k: "iteration", loop: label(loop), n: loop.at(-1)?.iteration ?? 0, ...(run === undefined ? {} : { run }) });
}

// 記録のノードが済んだ。取り込んだステップは、返すノードが済んだときに済む（部品を並べるノードが済んでも、まだ動いている）
function complete({ slot, exit }: Owner, name: string, t: number, from: number) {
  if (name === exit) change(slot, { state: slot.step.state === "failed" ? "failed" : "done", from, to: t });
}

// 記録のノードが飛ばされた。待っている箱か、中のノードが済んだ後に、返すノードが飛ばされた箱を、飛ばしにする。
// 繰り返しの 2 回め からの飛ばし（道のどれかの繰り返しが 2 回め から。loop）は、箱の状態を替えず（前の回で動いている）、回の区切りと飛ばした訳だけを並べる
function skip(pass: Pass, { slot, exit }: Owner, row: Row, name: string, t: number, from: number, loop: Path | undefined) {
  const { state } = slot.step;
  if (loop?.some((l) => l.iteration > 1)) {
    divide(pass, slot, loop, t);
    slot.step.items.push({ t, k: "skipped", cause: row.cause ?? null });
  } else if (state === "waiting" || (name === exit && state === "running")) skipped(slot, row, t, from);
}

// スクリプトの出力。記録の行では末尾だけに切れている（Archon の文書 guides/script-nodes.md）ので、実行の要約の全文（found）から作る
function scriptOutput(found: Output | undefined, t: number, loop: Path | undefined): Item {
  if (found === undefined) return { t, k: "out", missing: true, ...roundsOf(loop) };
  const { text, value, ...cut } = found;
  return { t, k: "out", ...textOrValue(text, value), ...cut, ...roundsOf(loop) };
}

// 記録のノードが動き出した: 繰り返しの新しい回なら回の区切りを、やり直しなら何回めかを書き、AI のノードなら、渡した文を組み直して並べる。loop は、繰り返しの中のノードの、その回
function begin(pass: Pass, at: Owner, row: Row, name: string, t: number, from: number, loop: Path | undefined) {
  const { slot } = at;
  change(slot, { state: "running", from });
  const { items } = slot.step;
  if (loop !== undefined) divide(pass, slot, loop, t);
  const key = loop === undefined ? name : `${name} ${keyOf(loop)}`;
  const count = (pass.starts.get(key) ?? 0) + 1;
  pass.starts.set(key, count);
  if (count > 1) items.push({ t, k: "round", node: name, attempt: count });
  const { ai } = at.node;
  if (ai === undefined) return;
  const resumes = ai.resumes === undefined ? {} : { resumes: { node: ai.resumes, ...(row.origin === undefined ? {} : { origin: row.origin }) } };
  const fill = (chunk: Chunk) => pass.fill(chunk, loop);
  if (ai.system !== undefined) items.push({ t, k: "system", parts: ai.system.map(fill), ...resumes });
  items.push({ t, k: "prompt", parts: ai.prompt.map(fill), ...resumes });
}

// AI のツールの出来事 1 つを、箱の出来事にする。path は記録のノード、exit は、その箱の出力を決めるノード、loop は、繰り返しの中のノードの、その回
function aiEvent(pass: Pass, path: string, exit: string, e: Event, t: number, items: Item[], loop: Path | undefined) {
  const live = pass.subs.calls.get(path) ?? [];
  pass.subs.calls.set(path, live);
  if (e.k === "call") aiCall(pass, path, exit, e, t, items, live, loop);
  else if (e.k === "failed") items.push({ t, k: "fail", text: e.output });
  else if (e.k === "said") items.push({ t, k: "say", text: e.text });
  else if (e.k === "warning") items.push({ t, k: "warning", code: e.code, message: e.message });
  else subEvent(e, t, items, live);
}

// ツールの呼び出し 1 つ。ツールの名前と引数は、AI ごとの読み替え（claude）を通して読む
function aiCall(pass: Pass, path: string, exit: string, e: Extract<Event, { k: "call" }>, t: number, items: Item[], live: string[], loop: Path | undefined) {
  const { id, name } = e;
  const call = claude(name, e.raw);
  if (call.k === "ask") {
    if (call.waits) pass.subs.sole.add(id);
    items.push({ t, k: "ask", id, to: call.to, ...(call.type === undefined ? {} : { type: call.type }), text: call.text });
  } else if (call.k === "skill") items.push({ t, k: "skill", name: call.name, text: call.text });
  else if (call.k === "answer") {
    // 箱が渡すのは、exit のノードの出力（実行の要約）。exit より前のノードの答えは、使われない。exit の答えは、その出力と同じ物を使った物にする。出力が JSON として読めなければ（切れた出力など）、どの答えを使ったかは決められない。
    const final = pass.outputOf(exit, loop)?.value;
    items.push({ t, k: "answer", value: e.raw, ...(exit !== path ? { used: false } : final === undefined ? {} : { used: Bun.deepEquals(final, e.raw) }), ...roundsOf(loop) });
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
