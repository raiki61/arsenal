// 後へ渡す変更を決めるスクリプト（pick-change.ts）のテスト。テストはスクリプトの隣に置く（方式設計書の「置き場と依存の向き」）。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { slashed } from "./run-file";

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

function run(paths: string, change = "", cwd = repo, base = "") {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "pick-change.ts")], {
    cwd,
    env: { ...env(), INPUTS_PATHS: paths, INPUTS_CHANGE: change, INPUTS_AGAINST: base, ARTIFACTS_DIR: work },
  });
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

test("パスの指定が無ければ、比べる先のブランチを渡されても、集めた変更をそのまま返す", () => {
  const r = run("", "/artifacts/collect/change.diff", repo, "feature/y");
  expect(r.code).toBe(0);
  expect(JSON.parse(r.stdout)).toEqual({ diff_path: "/artifacts/collect/change.diff" });
});

test("パスの指定と比べる先のブランチを両方渡すと、比べる先が効かないので、失敗する", () => {
  write("docs/new.md", "line\n");
  const r = run("docs", "", repo, "feature/y");
  expect(r.code).not.toBe(0);
  expect(r.stdout).toBe("");
  expect(r.stderr).toContain("pick-change: both paths and a branch to compare against were given.");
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
  expect(JSON.parse(r.stdout)).toEqual({ diff_path: slashed(path) });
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

// 頭のコメントに書いた、失敗する場合。どれも pick-change: で始まるエラーを出し、何も返さない。
const failures: [string, () => string, string][] = [
  [
    "git が無視する物だけのパス",
    () => {
      write("docs/run.log", "ignored\n");
      return "docs/run.log";
    },
    "pick-change: no file under docs/run.log ",
  ],
  ["リポジトリの外を指すパス", () => "../outside.md", "pick-change: git --literal-pathspecs ls-files"],
  ["git のパスの書き方（字のままで読むので、当たる物が無い）", () => "*.md", "pick-change: no file under *.md "],
  [
    "入れ子のリポジトリのフォルダ",
    () => {
      mkdirSync(join(repo, "docs/nested"));
      git("-C", "docs/nested", "init", "-q");
      return "docs";
    },
    "pick-change: docs/nested/ is a folder",
  ],
];
for (const [name, given, message] of failures)
  test(`失敗する: ${name}`, () => {
    const r = run(given());
    expect(r.code).not.toBe(0);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain(message);
  });

test("ARTIFACTS_DIR が無ければ、書かずに失敗する", () => {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "pick-change.ts")], { cwd: repo, env: { ...env(), INPUTS_PATHS: "docs" } });
  expect(child.exitCode).not.toBe(0);
  expect(child.stdout.toString()).toBe("");
  expect(child.stderr.toString()).toContain("pick-change: ARTIFACTS_DIR is not set.");
});

test("差分の頭に、何を入れて何を落としたかの文があり、中身の読めないファイルは 1 行、先の無いリンクは指す先の字で入る", () => {
  writeFileSync(join(repo, "docs/image.bin"), Buffer.from([0, 1, 2, 0, 255]));
  symlinkSync("missing-target.md", join(repo, "docs/link.md"));
  git("add", "-A");
  git("commit", "-qm", "binary and link");
  const r = run("docs");
  expect(r.code).toBe(0);
  const text = readFileSync(join(work, "pick-change", "change.diff"), "utf8");
  expect(text).toContain("It holds the files under docs as they are in the working tree");
  expect(text).toContain("Files that git ignores, and tracked files deleted from the working tree, are left out.");
  expect(text).toMatch(/Binary files \/dev\/null and b?\/?docs\/image\.bin differ/);
  expect(text).toContain("+++ b/docs/link.md");
  expect(text).toContain("+missing-target.md");
});
