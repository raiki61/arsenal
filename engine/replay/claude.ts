// 実行の再生の、AI ごとの読み替え（読む AI のツールは Claude Code の 1 つ）。AI を替えたら、直すのはここだけにする（方式設計書の「AI のツールに縛られない作り」）。
// Archon は、AI のツールの出来事を、Archon の決めた種類（tool_call、agent_message_chunk、subtask など）で渡すが、ツールの名前と引数の欄は、AI のツールの物のままである。
// ここだけが、Claude Code のツールの名前と引数の欄を知る。ほかは、ここが返す形（Call）だけを見る。知らない名前のツールは、止めずに、普通のツールの行にする。
// 2 つ目の AI が来るまで、AI を選ぶ仕組みは作らない。
// 入れた日: 2026-12-10（2026-12-11 に timeline.ts から分けた）
// 外す条件: replay.ts の頭と同じ。

export type Call =
  | { k: "ask"; to: string; type?: string; text: string; waits: boolean } // サブエージェントへの頼み。type は、既定（Claude Code の general-purpose）でない種類だけ。waits は、返るまで頼んだ AI が待つと、記録に書いてある物
  | { k: "skill"; name: string; text: string }
  | { k: "answer" } // 構造化した答え。値は、引数の全部
  | { k: "tool"; line: string }; // ほかのツール。line は、引数のうち 1 つ（パス、パターン、コマンドなど）。どれも無ければ、引数の全部
export function claude(name: string, raw: Record<string, unknown>): Call {
  const str = (x: unknown) => (typeof x === "string" ? x : undefined);
  const type = raw.subagent_type === "general-purpose" ? undefined : str(raw.subagent_type);
  if (name === "Agent") return { k: "ask", to: str(raw.description) ?? "sub-agent", ...(type === undefined ? {} : { type }), text: str(raw.prompt) ?? "", waits: raw.run_in_background === false };
  if (name === "Skill") return { k: "skill", name: str(raw.skill) ?? "", text: str(raw.args) ?? "" };
  if (name === "StructuredOutput") return { k: "answer" };
  const key = ["file_path", "pattern", "command", "path", "url", "query"].find((k) => typeof raw[k] === "string");
  return { k: "tool", line: key === undefined ? JSON.stringify(raw) : String(raw[key]) };
}
