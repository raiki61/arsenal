import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fail } from "./fail";

const dedicated = join(homedir(), ".arsenal");
const config = join(dedicated, "claude-config");
const archonHome = join(dedicated, "archon-home");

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
  return { ...passed, CLAUDE_CONFIG_DIR: config, ARCHON_HOME: archonHome };
}

// git が答える共通のディレクトリ。同じリポジトリの作業ツリーは、同じ値になる。git のリポジトリでなければ空になる。
const commonDir = (dir: string) => Bun.spawnSync(["git", "-C", dir, "rev-parse", "--path-format=absolute", "--git-common-dir"]).stdout.toString().trim();

// 専用の設定を、正本で上書きする。書き込みの禁止は、arsenal の区画を守るためのものなので、
// 起動したフォルダが arsenal（その作業ツリーを含む）のときだけ残す。別のリポジトリの同じ名前のディレクトリは止めない。
export function syncSettings(repo: string): void {
  try {
    mkdirSync(config, { recursive: true });
    mkdirSync(archonHome, { recursive: true });
    const settings = JSON.parse(readFileSync(join(repo, "launch/settings.json"), "utf8"));
    const own = commonDir(repo);
    if (own === "" || commonDir(process.cwd()) !== own) delete settings.permissions.deny;
    writeFileSync(join(config, "settings.json"), `${JSON.stringify(settings, null, 2)}\n`);
  } catch (error) {
    fail("settings-sync-failed", error instanceof Error ? error.message : String(error));
  }
}
