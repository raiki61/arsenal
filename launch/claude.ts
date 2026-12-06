import { copyFileSync, mkdirSync, renameSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fail } from "./fail";

const dedicated = join(homedir(), ".arsenal");
const config = join(dedicated, "claude-config");

// 子プロセスに通す名前。呼び出し元に無い名前は、空の値で作らない。
const PASSED = ["PATH", "HOME", "USER", "LANG", "TERM", "TMPDIR", "CLAUDE_CODE_OAUTH_TOKEN", "HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "http_proxy", "https_proxy", "no_proxy"];

// 認証を確かめ、子プロセスに渡す環境変数を作る。ファイルには触らない。
export function claudeEnv(): Record<string, string> {
  if (!process.env.CLAUDE_CODE_OAUTH_TOKEN) fail("auth-missing", "CLAUDE_CODE_OAUTH_TOKEN is not set");
  const passed: Record<string, string> = {};
  for (const name of PASSED) {
    const value = process.env[name];
    if (value !== undefined) passed[name] = value;
  }
  return { ...passed, CLAUDE_CONFIG_DIR: config, ARCHON_HOME: join(dedicated, "archon-home") };
}

// 専用の設定を、正本で上書きする。同時に動く実行が、書きかけのファイルを読まないように、別名に写してから置き換える。
export function syncSettings(repo: string): void {
  try {
    mkdirSync(config, { recursive: true });
    mkdirSync(join(dedicated, "archon-home"), { recursive: true });
    const partial = join(config, `settings.json.${process.pid}`);
    copyFileSync(join(repo, "launch/settings.json"), partial);
    renameSync(partial, join(config, "settings.json"));
  } catch (error) {
    fail("settings-sync-failed", error instanceof Error ? error.message : String(error));
  }
}
