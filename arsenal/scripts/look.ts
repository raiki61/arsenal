// 場所（ファイルかフォルダ）を指すと、開かずに、そこが取り込んでいる物か、外へ見せている物を返す道具 look の、MCP のサーバー。対象のリポジトリの中を読むだけである。
// Archon が script: で呼ぶ物ではない。展開が作る MCP の設定（docs/specs/launch.md の「環境変数、向け直す場所、展開」）を通して、`mcp:` を書いたステップの AI のノードが起動する。
// 読み取りは ast-grep の outline に任せる。版と SHA-512 をここに固定し、無ければ取って、Archon と同じ置き場（~/.arsenal/bin/）に置く。
// 取れなくても、知らない言語でも、失敗させずに、ファイルを読めと答える。つながらない MCP のサーバーは、Archon がノードごと失敗させるため。
// 足した訳: オーナーの判断。無くて困った事実はまだ無い。試した 2 件では 2〜3 回しか使われず、費用も指摘の大筋も変わらなかった。
// 外す条件: 使う回数か、見つかる物が、渡さないときと変わらないと、別の題材でも分かったとき。
import { existsSync, mkdirSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve } from "node:path";
import { createInterface } from "node:readline";

const VERSION = "0.51.4";
const SUMS: Record<string, string> = {
  "linux-x64-gnu": "dWRpL4D0prxUsI8EeIl6UhycdooMkOybGPkOU2FjzSkWBWAJzUwM8zMM4j0HxaJSjsnjDQZpB5yhC2/s++eZZw==",
  "linux-arm64-gnu": "uH7zbywaP/r9/LtDLvvEJHz1oxZcBroUbfVxF3+SNvBekDreaph8huPzabUCbwumzkc5DALOa9dEY7ojVDp61Q==",
  "darwin-arm64": "/klHzn3HzYzMj0bNNbSeeWpb9smLIrUnFY2BP6nZ3hxqIqYE49MxYmoGy4u7uB0DLQuT0Yx0pcf0spbVTGQMfg==",
  "darwin-x64": "Yczr579jltRSIKEs0oyFdgYQH5bFARc+GXuYCmGcWEy9Se5Oze1PoLC7ala7YQSEdZryTXuN9NyA0YgNL6LG4w==",
  "win32-x64-msvc": "knC9sUiwNvWTRNCGuJUMN0Is4Yr2c8r5nysV7T+2epex6GQFI0Bmpm/7p8N05LbzIYmkfby/DP05QdzyqCkaYA==",
  "win32-arm64-msvc": "kLgkUItG7dnF224qaMfdQgYhv7Vb8EZbmVNNY/NzYm683ZlznQyrI9vPZRPiYNrzP4gt8rGYTxuOC+DZW2QNSA==",
};
const LIMIT = 12_000; // 1 回の答えの字数。大きなフォルダを指しても、会話を埋めないため
export const NOTHING = "nothing to show: the outline tool is not available here, or does not know this language. Read the file instead.";

async function outliner(): Promise<string> {
  const exe = process.platform === "win32" ? ".exe" : "";
  const bin = join(homedir(), ".arsenal/bin", `ast-grep-${VERSION}${exe}`);
  if (existsSync(bin)) return bin;
  const name = `${process.platform}-${process.arch}${{ linux: "-gnu", win32: "-msvc" }[process.platform as string] ?? ""}`;
  const registry = process.env.LOOK_REGISTRY ?? "https://registry.npmjs.org"; // テストが、つながらない置き場を指すため
  const res = await fetch(`${registry}/@ast-grep/cli-${name}/-/cli-${name}-${VERSION}.tgz`, { signal: AbortSignal.timeout(60_000) });
  const body = await res.bytes();
  if (new Bun.CryptoHasher("sha512").update(body).digest("base64") !== SUMS[name]) throw new Error(`SHA-512 of ast-grep ${VERSION} for ${name} does not match`);
  const file = (await new Bun.Archive(body).files()).get(`package/ast-grep${exe}`);
  if (!file) throw new Error(`no ast-grep in the package for ${name}`);
  // 並んで動くステップが同時に取るので、別の一時の名前で書いてから付け替える。
  const tmp = `${bin}.${process.pid}.tmp`;
  try {
    mkdirSync(join(bin, ".."), { recursive: true });
    writeFileSync(tmp, await file.bytes(), { mode: 0o755 });
    renameSync(tmp, bin);
  } finally {
    rmSync(tmp, { force: true });
  }
  return bin;
}
let ready: Promise<string> | undefined;

export async function look(root: string, path: string, what: string): Promise<string> {
  const full = resolve(root, path);
  if (!existsSync(full)) return `no such path: ${path}`;
  const inside = relative(root, realpathSync(full));
  if (inside.startsWith("..") || isAbsolute(inside)) return `outside the repository: ${path}`;
  try {
    ready ??= outliner();
    const run = Bun.spawn([await ready, "outline", full, "--items", what], { cwd: root, stdout: "pipe", stderr: "ignore", timeout: 20_000 });
    const out = (await new Response(run.stdout).text()).replaceAll(`${root}/`, "").trim();
    if (out === "") return NOTHING;
    return out.length > LIMIT ? `${out.slice(0, LIMIT)}\n... cut. Point at a smaller place.` : out;
  } catch (error) {
    ready = undefined;
    return `${NOTHING} (${error instanceof Error ? error.message : String(error)})`;
  }
}

const tool = {
  name: "look",
  description:
    "Point at a file or a folder in the repository and see its outline without opening it: what it takes in, or what it shows to the outside, with the members of each type. Point at what you see to go one step further.",
  inputSchema: {
    type: "object",
    required: ["path", "what"],
    properties: {
      path: { type: "string", description: "File or folder, relative to the repository root." },
      what: {
        type: "string",
        enum: ["imports", "exports", "structure"],
        description: "imports: what the place takes in; exports: what it shows to others; structure: everything in it, private parts too.",
      },
    },
  },
  annotations: { readOnlyHint: true },
};

if (import.meta.main) {
  const root = realpathSync(process.cwd());
  const send = (message: object) => console.log(JSON.stringify({ jsonrpc: "2.0", ...message }));
  for await (const line of createInterface({ input: process.stdin })) {
    if (!line.trim()) continue;
    const { id, method, params } = JSON.parse(line);
    if (id === undefined) continue; // 知らせには答えない
    if (method === "initialize") send({ id, result: { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "look", version: VERSION } } });
    else if (method === "tools/list") send({ id, result: { tools: [tool] } });
    else if (method === "tools/call") send({ id, result: { content: [{ type: "text", text: await look(root, String(params.arguments?.path ?? ""), String(params.arguments?.what ?? "")) }] } });
    else if (method === "ping") send({ id, result: {} });
    else send({ id, error: { code: -32601, message: `no such method: ${method}` } });
  }
}
