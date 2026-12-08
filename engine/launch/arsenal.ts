import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { expand } from "../expand/expand";

const repo = join(import.meta.dir, "../..");
// 環境変数は、呼び出し元の値をそのまま渡す。認証と Claude Code の設定フォルダは、呼び出し元が決めた物だからである（docs/specs/launch.md の 3 章）。
// 替えるのは、Archon の実行状態を置く専用フォルダだけ（理由は、同じ 3 章）。認証が無いときだけ、下で足す（5 章）。
const home = join(homedir(), ".arsenal");
const env: Record<string, string | undefined> = { ...process.env, ARCHON_HOME: join(home, "archon-home") };

function fail(kind: string, detail: string): never {
  console.error(`launch: ${kind}: ${detail}`);
  process.exit(1);
}

const pinned = readFileSync(join(repo, "ARCHON_VERSION"), "utf8").split("\n")[0];
let installed: string | undefined;
let why = "";
try {
  const version = Bun.spawnSync(["archon", "--version"], { env, stdout: "pipe", stderr: "pipe" });
  installed = version.stdout.toString().match(/^Archon CLI (v\S+)/m)?.[1];
  // 版が読めなかったときは、Archon が失敗した理由（終了コードと標準エラーの頭）も出す。
  if (installed === undefined) why = ` (exit ${version.exitCode}: ${version.stderr.toString().split("\n")[0]})`;
} catch (error) {
  fail("version-mismatch", `ARCHON_VERSION pins ${pinned}, but archon cannot run: ${error instanceof Error ? error.message : String(error)}`);
}
if (installed !== pinned) fail("version-mismatch", `ARCHON_VERSION pins ${pinned}, but the installed archon is ${installed ?? "unknown"}${why}`);

// 認証は、呼び出し元の環境にあれば、そのまま使う。無ければ、使う人の鍵の窓口（CLAUDE_TOKEN_HELPER）に頼み、子の環境にだけ足す。
// Claude Code は、会話から打つコマンドに CLAUDE_CODE_OAUTH_TOKEN を渡さないためである（docs/specs/launch.md の 5 章）。
// 窓口が無い、失敗した、形の違う値を返したときは、何も足さない（Claude Code の保存済みのログインに委ねる）。値は出さない。
const given = ["CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_USE_BEDROCK", "CLAUDE_CODE_USE_VERTEX", "CLAUDE_CODE_USE_FOUNDRY"];
let auth = given.find((name) => !["", "0", "false", "no"].includes(env[name]?.toLowerCase() ?? ""));
if (auth === undefined && env.CLAUDE_TOKEN_HELPER) {
  let token = "";
  try {
    const helper = Bun.spawnSync([env.CLAUDE_TOKEN_HELPER, env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude")], { env, stdout: "pipe", stderr: "ignore", timeout: 10_000 });
    if (helper.exitCode === 0) token = helper.stdout.toString().trim();
  } catch {}
  auth = token.startsWith("sk-ant-oat01-") ? "helper" : "helper-miss";
  if (auth === "helper") env.CLAUDE_CODE_OAUTH_TOKEN = token;
}
console.error(`launch: auth: ${auth ?? "none"}`);

// 呼び出し元の引数の後ろ（`--` があれば、その前）に足す。Archon は、重なったオプションの後ろの値を使い、`--` の後ろはオプションとして読まない。
// 渡す場所は、リポジトリではなく、動かす直前に作った展開先である（docs/specs/launch.md の 3 章）。
const args = process.argv.slice(2);
if (args[0] === "workflow" && args[1] === "run") {
  let source: string;
  try {
    source = expand(repo, join(home, "packs"));
  } catch (error) {
    fail("expand-failed", error instanceof Error ? error.message : String(error));
  }
  const end = args.indexOf("--");
  args.splice(end < 0 ? args.length : end, 0, "--workflow-source", source, "--config", join(import.meta.dir, "archon-config.yaml"));
}
const child = Bun.spawn(["archon", ...args], { env, stdio: ["inherit", "inherit", "inherit"] });
process.exit(await child.exited);
