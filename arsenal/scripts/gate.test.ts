// 合否判定（gate.ts）のテスト。いつも通すだけの合否判定が、ここで落ちることを確かめる（合否を AI の外で決める。開発ルールの「合否は、AI の外にある基準で判定する」）。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let repo: string;
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "gate-"));
  Bun.spawnSync(["git", "init", "-q", repo]);
  mkdirSync(join(repo, "sub"));
});
afterEach(() => rmSync(repo, { recursive: true }));

function run(command: string | undefined, cwd = repo) {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "gate.ts")], { cwd, env: { PATH: process.env.PATH ?? "", ...(command === undefined ? {} : { INPUTS_COMMAND: command }) } });
  return { code: child.exitCode, stdout: child.stdout.toString(), stderr: child.stderr.toString() };
}

test("検査が通れば、通し、動かしたコマンドを返す", () => {
  const r = run("true");
  expect(r.code).toBe(0);
  expect(JSON.parse(r.stdout)).toEqual({ command: "true" });
});

test("検査が通らなければ、失敗させ、検査の出力の終わりを出す", () => {
  const r = run("echo broken-check; exit 3");
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("gate: the checks failed (exit code 3)");
  expect(r.stderr).toContain("broken-check");
  expect(r.stdout).toBe("");
});

test("通らないときの文に、このスクリプトのソースの行を出さない", () => {
  const r = run("exit 1");
  expect(r.stderr).not.toContain("process.stderr.write");
  expect(r.stderr).not.toContain("gate.ts");
});

test("検査の出力は、標準出力と標準エラー出力を出た順につなぎ、末尾の 100 行だけを出す", () => {
  const r = run("seq 1 150; echo to-stderr >&2; exit 1");
  expect(r.stderr).toContain("\n52\n");
  expect(r.stderr).not.toContain("\n51\n");
  expect(r.stderr).toMatch(/150\nto-stderr\n$/);
});

test("コマンドが空なら、通さずに失敗させる", () => {
  for (const command of ["", undefined]) {
    const r = run(command);
    expect(r.code).not.toBe(0);
    expect(r.stderr).toContain("gate: no command to run the checks");
  }
});

test("検査は、下のフォルダから呼ばれても、リポジトリの根で動く", () => {
  const r = run("test -d .git", join(repo, "sub"));
  expect(r.code).toBe(0);
});
