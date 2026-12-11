// フィクスチャ（arsenal/tests/）で、ワークフローとステップの配線を、AI を呼ばずに確かめる。使い方: bun run --cwd dev workflow-test
// Archon の workflow test は、例をプロジェクトの .archon/workflows/ の下でしか探さず、展開先をそのまま渡すと例を見つけない。
// そこで、展開した形を、使い捨てのプロジェクトの .archon/workflows/arsenal/ に写して commit し、起動スクリプトを通して動かす。
// commit するのは、exec-code の例が HEAD の作業ツリーで動くためである。展開先も使い捨ての場所に作り、~/.arsenal/packs には書かない。
// Archon の workflow test が --workflow-source の下の例を読むようになったら、このファイルは外せる（開発ルールの「Archon に無い機能を、自作で補わない」）。
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expand } from "../expand/expand";

const repo = join(import.meta.dir, "../..");
const tmp = mkdtempSync(join(tmpdir(), "arsenal-workflow-test-"));
try {
  const project = join(tmp, "project");
  cpSync(expand(repo, join(tmp, "packs")), join(project, ".archon/workflows/arsenal"), { recursive: true });
  for (const args of [
    ["init", "-q"],
    ["add", "-A"],
    ["-c", "user.name=workflow-test", "-c", "user.email=workflow-test@example.invalid", "commit", "-q", "-m", "fixtures"],
  ]) {
    // 動かす人の git の設定（署名の強制、共通のフックなど）を読まない。
    const git = Bun.spawnSync(["git", "-C", project, ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" } });
    if (git.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${git.stderr.toString()}`);
  }
  const child = Bun.spawn([process.execPath, join(import.meta.dir, "arsenal.ts"), "workflow", "test", ...process.argv.slice(2)], { cwd: project, stdio: ["inherit", "inherit", "inherit"] });
  process.exitCode = await child.exited;
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
