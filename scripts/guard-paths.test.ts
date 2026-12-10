// 守る所の状態を取るスクリプト（guard-paths.ts）のテスト。何もしない（いつも通す）実装が、ここで落ちることを確かめる。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let repo: string;
const git = (...args: string[]) => Bun.spawnSync(["git", "-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args]);
const write = (file: string, text: string) => {
  mkdirSync(join(repo, file, ".."), { recursive: true });
  writeFileSync(join(repo, file), text);
};
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "guard-paths-"));
  git("init", "-q", "-b", "main");
  write("MARK", "");
  write("kept/a.md", "a\n");
  write("free/b.ts", "b\n");
  git("add", "-A");
  git("commit", "-qm", "init");
});
afterEach(() => rmSync(repo, { recursive: true }));

function run(before = "", marker = "MARK") {
  const env = { PATH: process.env.PATH ?? "", INPUTS_PATHS: "kept", INPUTS_MARKER: marker, INPUTS_BEFORE: before };
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "guard-paths.ts")], { cwd: repo, env });
  return { code: child.exitCode, state: child.exitCode === 0 ? (JSON.parse(child.stdout.toString()) as { state: string }).state : "" };
}

test("守る所の外が変わっても、通す", () => {
  const before = run().state;
  write("free/b.ts", "changed\n");
  expect(run(before).code).toBe(0);
});

test("守る所のファイルを書き換えるか足すと、失敗させる", () => {
  const before = run().state;
  write("kept/a.md", "changed\n");
  expect(run(before).code).not.toBe(0);
  git("checkout", "--", "kept/a.md");
  write("kept/new.md", "new\n");
  expect(run(before).code).not.toBe(0);
});

test("印のファイルが無いリポジトリでは、守らない", () => {
  const before = run("", "NO-MARK").state;
  expect(before).toBe("unguarded");
  write("kept/a.md", "changed\n");
  expect(run(before, "NO-MARK").code).toBe(0);
});
