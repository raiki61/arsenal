// 差分を集めるスクリプト（scripts/collect.ts）のテスト。scripts/ の中身は、展開のときにパックへ写るので、テストはここに置く。
// 一時の git リポジトリで、Archon と同じ渡し方（BASE_BRANCH と ARTIFACTS_DIR の環境変数、対象のリポジトリで起動）で動かす。
// ワークフローの答えの例（tests/workflows/review-change/）は、このノードを差し替えるので、ここの処理は通らない。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let repo: string;
let work: string;
const git = (...args: string[]) => Bun.spawnSync(["git", "-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args]);
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "collect-"));
  work = mkdtempSync(join(tmpdir(), "collect-work-"));
  git("init", "-q", "-b", "main");
  writeFileSync(join(repo, "a.txt"), "a\n");
  git("add", "-A");
  git("commit", "-qm", "init");
});
afterEach(() => {
  rmSync(repo, { recursive: true });
  rmSync(work, { recursive: true });
});

function collect() {
  const env = { PATH: process.env.PATH ?? "", HOME: work, BASE_BRANCH: "main", ARTIFACTS_DIR: work };
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "scripts/collect.ts")], { cwd: repo, env });
  return { code: child.exitCode, stdout: child.stdout.toString(), stderr: child.stderr.toString() };
}

test("commit した変更、commit していない変更、追跡していない新しいファイルが、1 つの差分のファイルに入る。頭に、何の差分かが書いてある", () => {
  git("checkout", "-qb", "work");
  writeFileSync(join(repo, "a.txt"), "a\ncommitted\n");
  git("commit", "-qam", "change");
  writeFileSync(join(repo, "a.txt"), "a\ncommitted\nuncommitted\n");
  writeFileSync(join(repo, "new.md"), "new line\n");
  const r = collect();
  expect(r.code).toBe(0);
  const out = JSON.parse(r.stdout);
  expect(out.base).toBe("main");
  expect(out.diff_path).toBe(join(work, "collect", "change.diff"));
  const diff = readFileSync(out.diff_path, "utf8");
  expect(diff).toStartWith("This file is the change under review, as a unified diff.\n");
  for (const line of ["+committed", "+uncommitted", "+new line"]) expect(diff).toContain(line);
});

test("変更が無いと、レビューする変更が無いと言って失敗し、何も返さない", () => {
  const r = collect();
  expect(r.code).not.toBe(0);
  expect(r.stdout).toBe("");
  expect(r.stderr).toContain("collect: no change to review: ");
});
