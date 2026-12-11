// 作業ツリーの状態を取るスクリプト（tree-state.ts）のテスト。テストはスクリプトの隣に置く（方式設計書の「置き場と依存の向き」）。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let repo: string;
let home: string;
const env = () => ({ PATH: process.env.PATH ?? "", HOME: home, GIT_CONFIG_NOSYSTEM: "1" });
const git = (...args: string[]) => Bun.spawnSync(["git", "-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { env: env() });
const write = (file: string, text: string) => writeFileSync(join(repo, file), text);
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "tree-state-"));
  home = mkdtempSync(join(tmpdir(), "tree-state-home-"));
  git("init", "-q", "-b", "main");
  write("a.txt", "a\n");
  git("add", "-A");
  git("commit", "-qm", "init");
  write("a.txt", "a\nchanged\n");
  write("new.txt", "new\n");
});
afterEach(() => {
  rmSync(repo, { recursive: true });
  rmSync(home, { recursive: true });
});

function run(before?: string) {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "tree-state.ts")], { cwd: repo, env: { ...env(), ...(before === undefined ? {} : { INPUTS_BEFORE: before }) } });
  return { code: child.exitCode, stdout: child.stdout.toString(), stderr: child.stderr.toString() };
}
const state = () => {
  const r = run();
  expect(r.code).toBe(0);
  return (JSON.parse(r.stdout) as { state: string }).state;
};

test("変わっていなければ、同じ状態を返し、前の値と比べても通る", () => {
  const before = state();
  expect(state()).toBe(before);
  expect(run(before).code).toBe(0);
  expect(run("").code).toBe(0); // 空は、前の状態を取る呼び方で、比べない
});

test.each([
  ["追跡しているファイルの中身", () => write("a.txt", "a\nchanged\nagain\n")],
  ["追跡していないファイルの中身", () => write("new.txt", "new\nagain\n")],
  ["追跡していないファイルを足す", () => write("other.txt", "x\n")],
  ["commit", () => git("commit", "-qam", "c")],
  ["中身を変えない commit（HEAD だけが動く）", () => git("commit", "-q", "--allow-empty", "-m", "e")],
  ["stash に積む（作業ツリーから変更が消える）", () => git("stash", "push", "-q")],
])("%s が変わると、前の値と比べて失敗する", (_, change) => {
  const before = state();
  change();
  const r = run(before);
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("tree-state: the working tree of the target repository changed");
  expect(r.stdout).toBe("");
});

test("追跡していない、壊れたシンボリックリンクと、入れ子のリポジトリがあっても、状態を返す", () => {
  symlinkSync("missing-target", join(repo, "broken-link"));
  mkdirSync(join(repo, "nested"));
  Bun.spawnSync(["git", "-C", join(repo, "nested"), "init", "-q"], { env: env() });
  const before = state();
  expect(run(before).code).toBe(0);
});
