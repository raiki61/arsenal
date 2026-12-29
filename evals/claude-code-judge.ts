// ReviewBench の採点のコードが使う AI の部品（@earendil-works/pi-coding-agent）の代わり。問いを、手元の Claude Code（claude -p）に渡す。
// 形は、outside-bench.md の手順 1 の版の scripts/eval/matcher.ts と scripts/classifier/classify.ts が呼ぶ物だけである。再試行と圧縮の指定は無視し、Claude Code の既定に任せる。道具を使った出来事は送らない。
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";

type Message = { role: "user" | "assistant"; content: { type: "text"; text: string }[] };
type Usage = { input: number; output: number; cacheRead: number; cacheWrite: number; cost: { total: number } };
type TurnEnd = { type: "turn_end"; message: { usage: Usage } };
type Result = {
  type: string;
  is_error: boolean;
  result?: string;
  subtype: string;
  total_cost_usd: number;
  usage: { input_tokens: number; output_tokens: number; cache_read_input_tokens: number; cache_creation_input_tokens: number };
};
type Options = { cwd: string; model: { id: string }; thinkingLevel: string; resourceLoader: DefaultResourceLoader; tools?: string[] };

const TOOLS: Record<string, string> = { read: "Read", grep: "Grep", find: "Glob", ls: "Glob" };
// 道具を使わせない呼び出しは、tools を渡さない。
const toolList = ({ tools = [] }: Options) =>
  [
    ...new Set(
      tools.map((name) => {
        const tool = TOOLS[name];
        if (tool === undefined) throw new Error(`claude-code-judge: unknown tool ${name}`);
        return tool;
      }),
    ),
  ].join(",");

class Session {
  readonly messages: Message[] = [];
  private readonly listeners: ((event: TurnEnd) => void)[] = [];
  private readonly child;
  private readonly lines;
  private readonly broken: Promise<never>;
  private spent = 0; // Claude Code が返す費用は、会話の始めからの合計（トークンの数は、問いごと）

  constructor(options: Options) {
    // 使う人の設定、フック、対象のリポジトリの指示を外す。採点の指示だけで判定させるため。
    const alone = ["--setting-sources", "", "--strict-mcp-config", "--no-session-persistence"];
    const stream = ["--input-format", "stream-json", "--output-format", "stream-json", "--verbose"];
    const judge = ["--model", options.model.id, "--effort", options.thinkingLevel, "--system-prompt", options.resourceLoader.systemPrompt, "--tools", toolList(options)];
    this.child = spawn("claude", ["-p", ...judge, ...alone, ...stream], { cwd: options.cwd, stdio: ["pipe", "pipe", "inherit"] });
    this.lines = createInterface({ input: this.child.stdout })[Symbol.asyncIterator]();
    // 起動できないと、出力が閉じず、答えを待ったまま返らない。
    this.broken = new Promise((_, reject) => {
      for (const source of [this.child, this.child.stdin]) source.on("error", reject);
    });
    this.broken.catch(() => {});
  }
  subscribe(listener: (event: TurnEnd) => void) {
    this.listeners.push(listener);
  }
  async prompt(text: string) {
    const message: Message = { role: "user", content: [{ type: "text", text }] };
    this.messages.push(message);
    this.child.stdin.write(`${JSON.stringify({ type: "user", message })}\n`);
    const { is_error, result = "", subtype, usage, total_cost_usd } = await Promise.race([this.result(), this.broken]);
    this.messages.push({ role: "assistant", content: [{ type: "text", text: result }] });
    const cost = { total: total_cost_usd - this.spent };
    this.spent = total_cost_usd;
    const counts = { input: usage.input_tokens, output: usage.output_tokens, cacheRead: usage.cache_read_input_tokens, cacheWrite: usage.cache_creation_input_tokens };
    for (const listener of this.listeners) listener({ type: "turn_end", message: { usage: { ...counts, cost } } });
    if (is_error) throw new Error(`claude-code-judge: ${result || subtype}`);
  }
  private async result(): Promise<Result> {
    for (let line = await this.lines.next(); !line.done; line = await this.lines.next()) {
      const event = JSON.parse(line.value) as Result;
      if (event.type === "result") return event;
    }
    if (this.child.exitCode === null && this.child.signalCode === null) await once(this.child, "exit");
    throw new Error(`claude-code-judge: claude ended without an answer (${this.child.exitCode ?? this.child.signalCode})`);
  }
  abort() {
    this.child.kill("SIGKILL");
  }
  dispose() {
    console.log(`  judge cost: $${this.spent.toFixed(2)}`);
    this.child.stdin.end();
  }
}

export const createAgentSession = async (options: Options) => ({ session: new Session(options) });
export class DefaultResourceLoader {
  readonly systemPrompt: string;
  constructor(options: { systemPrompt: string }) {
    this.systemPrompt = options.systemPrompt;
  }
  async reload() {}
}
// 名前が在るかは確かめない。無い名前は、claude が最初の問いで断る。
const models = () => [{ provider: "claude-code", id: process.argv[process.argv.indexOf("--model") + 1], name: "", cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } }];
export const ModelRegistry = { create: () => ({ getAvailable: models, getAll: models }) };
export const AuthStorage = { create: () => ({}) };
export const SessionManager = { inMemory: () => ({}), create: () => ({}) };
export const SettingsManager = { inMemory: () => ({}) };
export const getAgentDir = () => "";
