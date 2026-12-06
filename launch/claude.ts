import { copyFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export function fail(kind: string, detail: string): never {
  console.error(`launch: ${kind}: ${detail}`);
  process.exit(1);
}

// 呼び出し元に無い名前は、空の値で作らない。
const PASSED = ["PATH", "HOME", "USER", "LANG", "TERM", "TMPDIR", "CLAUDE_CODE_OAUTH_TOKEN"].concat(["HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY"].flatMap((name) => [name, name.toLowerCase()]));

export function claudeEnv(repo: string, env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  if (!env.CLAUDE_CODE_OAUTH_TOKEN) fail("auth-missing", "環境変数 CLAUDE_CODE_OAUTH_TOKEN が無い");
  const home = join(homedir(), ".arsenal");
  const config = join(home, "claude-config");
  const archonHome = join(home, "archon-home");
  try {
    mkdirSync(config, { recursive: true });
    mkdirSync(archonHome, { recursive: true });
    copyFileSync(join(repo, "launch/settings.json"), join(config, "settings.json"));
  } catch (error) {
    fail("settings-sync-failed", error instanceof Error ? error.message : String(error));
  }
  const passed: Record<string, string> = {};
  for (const name of PASSED) {
    const value = env[name];
    if (value !== undefined) passed[name] = value;
  }
  return { ...passed, CLAUDE_CONFIG_DIR: config, ARCHON_HOME: archonHome };
}
