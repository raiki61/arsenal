// collect を、一時の git リポジトリで動かして確かめる。ワークフローの例（fixtures）は、このノードを差し替えるので、ここの処理は通らない。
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
async function collect() {
  const env = { PATH: process.env.PATH ?? "", BASE_BRANCH: "main", ARTIFACTS_DIR: work };
  const child = Bun.spawn([process.execPath, join(import.meta.dir, "collect.ts")], { cwd: repo, env, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { stdout, stderr, code };
}

test("追跡していない新しいファイルも、差分のファイルに入る。ファイルの頭に、何の差分かが書いてある", async () => {
  writeFileSync(join(repo, "new.md"), "new line\n");
  const r = await collect();
  expect(r.code).toBe(0);
  const diff = readFileSync(JSON.parse(r.stdout).diff_path, "utf8");
  expect(diff).toStartWith("This file is the change under review, as a unified diff.\n");
  expect(diff).toContain("+new line");
});

test("変更が無いと、レビューする変更が無いと言って失敗する", async () => {
  const r = await collect();
  expect(r.code).toBe(1);
  expect(r.stdout).toBe("");
  expect(r.stderr).toStartWith("collect: no change to review: ");
});
