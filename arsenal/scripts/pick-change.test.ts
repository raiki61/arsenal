// 比べる変更を決めるスクリプト（pick-change.ts）のテスト。テストはスクリプトの隣に置く（方式設計書の「置き場と依存の向き」）。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let repo: string;
let work: string;
// git もスクリプトも、使い捨ての HOME で動かす。手元の git の設定（署名など）で、テストの commit が止まらないようにするため。
const env = () => ({ PATH: process.env.PATH ?? "", HOME: work, GIT_CONFIG_NOSYSTEM: "1" });
const git = (...args: string[]) => Bun.spawnSync(["git", "-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { env: env() });
const write = (file: string, text: string) => writeFileSync(join(repo, file), text);
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "pick-change-"));
  work = mkdtempSync(join(tmpdir(), "pick-change-work-"));
  git("init", "-q", "-b", "main");
  mkdirSync(join(repo, "docs"));
  write("docs/design.md", "# design\nkept line\n");
  write("other.md", "other\n");
  write(".gitignore", "*.log\n");
  git("add", "-A");
  git("commit", "-qm", "init");
});
afterEach(() => {
  rmSync(repo, { recursive: true });
  rmSync(work, { recursive: true });
});

function run(paths: string, change = "", cwd = repo) {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "pick-change.ts")], { cwd, env: { ...env(), INPUTS_PATHS: paths, INPUTS_CHANGE: change, ARTIFACTS_DIR: work } });
  return { code: child.exitCode, stdout: child.stdout.toString(), stderr: child.stderr.toString() };
}

test("パスの指定が無ければ、集めた変更の差分のパスをそのまま返す", () => {
  const r = run("", "/artifacts/collect/change.diff");
  expect(r.code).toBe(0);
  expect(JSON.parse(r.stdout)).toEqual({ diff_path: "/artifacts/collect/change.diff" });
});

test("パスの指定も集めた変更も無ければ、比べる物が無いと言って失敗し、何も返さない", () => {
  const r = run("", "");
  expect(r.code).not.toBe(0);
  expect(r.stdout).toBe("");
  expect(r.stderr).toContain("pick-change: neither paths nor a collected change was given.");
});

test("パスが空白だけなら、呼ぶ側の条件と食い違うので、集めた変更に替えずに失敗する", () => {
  const r = run("  ", "/artifacts/collect/change.diff");
  expect(r.code).not.toBe(0);
  expect(r.stdout).toBe("");
  expect(r.stderr).toContain("pick-change: the paths are only blanks.");
});

test("指定したフォルダとファイルの、追跡している物と追跡していない新しい物が、丸ごと足した差分になる。指定の外と、無視される物と、作業ツリーから消した物は入らない。重なった指定でも 1 回だけ入る。下のフォルダから呼んでも、パスは根から読む", () => {
  write("docs/new.md", "untracked line\n");
  write("docs/run.log", "ignored line\n");
  write("docs/design.md", "# design\nkept line\nuncommitted line\n");
  write("docs/gone.md", "gone\n");
  git("add", "docs/gone.md");
  git("commit", "-qm", "gone");
  rmSync(join(repo, "docs/gone.md"));
  const r = run("docs other.md docs/design.md", "", join(repo, "docs"));
  expect(r.code).toBe(0);
  const path = join(work, "pick-change", "change.diff");
  expect(JSON.parse(r.stdout)).toEqual({ diff_path: path });
  const text = readFileSync(path, "utf8");
  expect(text).toStartWith("This file is the change, as a unified diff.\n");
  for (const line of ["+++ b/docs/design.md", "+++ b/docs/new.md", "+++ b/other.md", "+# design", "+uncommitted line", "+untracked line", "+other"]) expect(text).toContain(line);
  for (const line of ["ignored line", "gone"]) expect(text).not.toContain(line);
  expect(text.split("+++ b/docs/design.md").length).toBe(2); // 重なった指定でも、1 回だけ入る
});

test("指定したパスのどれかにファイルが無ければ、そのパスを挙げて失敗し、何も返さない", () => {
  const r = run("docs missing.md", "");
  expect(r.code).not.toBe(0);
  expect(r.stdout).toBe("");
  expect(r.stderr).toContain("pick-change: no file under missing.md ");
});
