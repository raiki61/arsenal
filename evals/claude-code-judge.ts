// ReviewBench の採点のコードが使う AI の部品（@earendil-works/pi-coding-agent）の代わり。問いを、手元の Claude Code（claude -p）に渡す。
// 採点のコードを書き換えず、API キーも使わずに採点するため、このファイルを、その部品の名前で node_modules に置く。置き方は outside-bench.md。
// 持つのは、採点のコードが呼ぶ形だけである。ReviewBench の版を替えて、無い物を呼ばれたら、読み込みか呼び出しで失敗する。
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";

type Message = { role: "user" | "assistant"; content: { type: "text"; text: string }[]; errorMessage?: string };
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
  readonly sessionFile = undefined;
  private readonly listeners: ((event: TurnEnd) => void)[] = [];
  private readonly child;
  private readonly lines;
  private spent = 0; // Claude Code が返す費用は、会話の始めからの合計なので、差を取る

  constructor(options: Options) {
    // 使う人の設定、フック、対象のリポジトリの指示を外す。採点の指示だけで判定させるため。
    const alone = ["--setting-sources", "", "--strict-mcp-config", "--no-session-persistence"];
    const stream = ["--input-format", "stream-json", "--output-format", "stream-json", "--verbose"];
    const judge = ["--model", options.model.id, "--effort", options.thinkingLevel, "--system-prompt", options.resourceLoader.systemPrompt, "--tools", toolList(options)];
    this.child = spawn("claude", ["-p", ...judge, ...alone, ...stream], { cwd: options.cwd, stdio: ["pipe", "pipe", "inherit"] });
    this.lines = createInterface({ input: this.child.stdout })[Symbol.asyncIterator]();
  }
  subscribe(listener: (event: TurnEnd) => void) {
    this.listeners.push(listener);
  }
  async prompt(text: string) {
    const message: Message = { role: "user", content: [{ type: "text", text }] };
    this.messages.push(message);
    this.child.stdin.write(`${JSON.stringify({ type: "user", message })}\n`);
    const { is_error, result = "", subtype, usage, total_cost_usd } = await this.result();
    this.messages.push({ role: "assistant", content: [{ type: "text", text: result }], ...(is_error ? { errorMessage: result || subtype } : {}) });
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
    throw new Error(`claude-code-judge: claude ended without an answer (exit ${this.child.exitCode})`);
  }
  async abort() {
    if (this.child.exitCode !== null || this.child.signalCode !== null) return;
    this.child.kill();
    await once(this.child, "exit");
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
// 採点のコマンドに渡したモデルを、そのまま在る物として答える。無い名前は、claude が最初の問いで断る。
const models = () => [{ provider: "claude-code", id: process.argv[process.argv.indexOf("--model") + 1], name: "", cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } }];
export const ModelRegistry = { create: () => ({ getAvailable: models, getAll: models }) };
export const AuthStorage = { create: () => ({}) };
export const SessionManager = { inMemory: () => ({}), create: () => ({}) };
export const SettingsManager = { inMemory: () => ({}) };
export const getAgentDir = () => "";
