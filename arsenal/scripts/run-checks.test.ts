// 検査を動かして結果を返すスクリプト（run-checks.ts）のテスト。通っても通らなくても失敗せず、通ったかと、出力の末尾を書いたファイルを返すことを確かめる。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let repo: string;
let artifacts: string;
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "run-checks-"));
  artifacts = mkdtempSync(join(tmpdir(), "run-checks-artifacts-"));
  Bun.spawnSync(["git", "init", "-q", repo]);
});
afterEach(() => {
  rmSync(repo, { recursive: true });
  rmSync(artifacts, { recursive: true });
});

function run(command: string) {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "run-checks.ts")], {
    cwd: repo,
    env: { PATH: process.env.PATH ?? "", ARTIFACTS_DIR: artifacts, INPUTS_COMMAND: command },
  });
  return { code: child.exitCode, stdout: child.stdout.toString(), stderr: child.stderr.toString() };
}

test("検査が通らなくても失敗せず、通らなかったことと、出力を書いたファイルを返す", () => {
  const r = run("echo broken-check; exit 3");
  expect(r.code).toBe(0);
  const out = JSON.parse(r.stdout);
  expect(out.passed).toBe(false);
  expect(readFileSync(out.output_path, "utf8")).toBe("broken-check\n");
});

test("検査が通れば、通ったことを返す", () => {
  const r = run("echo fine");
  expect(r.code).toBe(0);
  expect(JSON.parse(r.stdout).passed).toBe(true);
});

test("コマンドが空なら、動かさずに失敗させる", () => {
  const r = run(" ");
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("run-checks: no command to run the checks");
  expect(r.stdout).toBe("");
});
