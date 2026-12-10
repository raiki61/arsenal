// 守る所の状態を取るスクリプト（guard-paths.ts）のテスト。いつも通すだけの実装が、ここで落ちることを確かめる。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let repo: string;
let home: string;
const env = () => ({ PATH: process.env.PATH ?? "", HOME: home, GIT_CONFIG_NOSYSTEM: "1" });
const git = (...args: string[]) => Bun.spawnSync(["git", "-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { env: env() });
const write = (file: string, text: string) => {
  mkdirSync(join(repo, file, ".."), { recursive: true });
  writeFileSync(join(repo, file), text);
};
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "guard-paths-"));
  home = mkdtempSync(join(tmpdir(), "guard-paths-home-"));
  git("init", "-q", "-b", "main");
  write("MARK", "");
  write("kept/a.md", "a\n");
  write("free/b.ts", "b\n");
  git("add", "-A");
  git("commit", "-qm", "init");
});
afterEach(() => {
  rmSync(repo, { recursive: true });
  rmSync(home, { recursive: true });
});

function run(before = "", marker = "MARK", paths = "kept") {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "guard-paths.ts")], { cwd: repo, env: { ...env(), INPUTS_PATHS: paths, INPUTS_MARKER: marker, INPUTS_BEFORE: before } });
  const stdout = child.stdout.toString();
  return { code: child.exitCode, stdout, stderr: child.stderr.toString(), state: child.exitCode === 0 ? (JSON.parse(stdout) as { state: string }).state : "" };
}
const changed = (r: ReturnType<typeof run>) => {
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("guard-paths: files under kept changed during the run");
  expect(r.stdout).toBe("");
};

test("守る所の外が変わっても、通す", () => {
  const before = run().state;
  write("free/b.ts", "changed\n");
  expect(run(before).code).toBe(0);
});

test("守る所のファイルを書き換えるか足すと、失敗させる", () => {
  const before = run().state;
  write("kept/a.md", "changed\n");
  changed(run(before));
  git("checkout", "--", "kept/a.md");
  write("kept/new.md", "new\n");
  changed(run(before));
});

test("印のファイルがあるのに、守る所が無ければ、失敗させる", () => {
  const r = run("", "MARK", "kept gone");
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("guard-paths: gone not found although MARK is there");
});

test("守る所に、壊れたシンボリックリンクと入れ子のリポジトリがあっても、状態を返す", () => {
  symlinkSync("missing-target", join(repo, "kept/broken-link"));
  mkdirSync(join(repo, "kept/nested"));
  Bun.spawnSync(["git", "-C", join(repo, "kept/nested"), "init", "-q"], { env: env() });
  expect(run(run().state).code).toBe(0);
});

test("印のファイルが無いリポジトリでは、守らない", () => {
  const before = run("", "NO-MARK").state;
  expect(before).toBe("unguarded");
  write("kept/a.md", "changed\n");
  expect(run(before, "NO-MARK").code).toBe(0);
});
