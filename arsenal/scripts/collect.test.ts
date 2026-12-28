// ワークフローのフィクスチャは、ほとんどがこのスクリプトのノードを差し替えるので、ここの処理の中身はこのテストだけが確かめる。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { slashed } from "./run-file";

let repo: string;
let work: string;
// git も collect も、使い捨ての HOME で動かす。手元の git の設定（署名など）で、テストの commit が止まらないようにするため。
const env = () => ({ PATH: process.env.PATH ?? "", HOME: work, GIT_CONFIG_NOSYSTEM: "1" });
const git = (...args: string[]) => Bun.spawnSync(["git", "-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { env: env() });
const write = (file: string, text: string) => writeFileSync(join(repo, file), text);
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "collect-"));
  work = mkdtempSync(join(tmpdir(), "collect-work-"));
  git("init", "-q", "-b", "main");
  write("a.txt", "a\n");
  git("add", "-A");
  git("commit", "-qm", "init");
  git("checkout", "-qb", "work");
});
afterEach(() => {
  rmSync(repo, { recursive: true });
  rmSync(work, { recursive: true });
});

function collect(cwd = repo, base = "main", given = "") {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "collect.ts")], { cwd, env: { ...env(), BASE_BRANCH: base, INPUTS_AGAINST: given, ARTIFACTS_DIR: work } });
  return { code: child.exitCode, stdout: child.stdout.toString(), stderr: child.stderr.toString() };
}
const diff = (cwd = repo, given = "") => {
  const r = collect(cwd, "main", given);
  expect(r.code).toBe(0);
  expect(JSON.parse(r.stdout)).toEqual({ diff_path: slashed(join(work, "collect", "change.diff")) });
  return readFileSync(join(work, "collect", "change.diff"), "utf8");
};

test("commit した変更、commit していない変更、追跡していない新しいファイルが、1 つの差分のファイルに入る。頭に、何の差分かが書いてある", () => {
  write("a.txt", "a\ncommitted\n");
  git("commit", "-qam", "change");
  write("a.txt", "a\ncommitted\nuncommitted\n");
  write("new.md", "new line\n");
  const text = diff();
  expect(text).toStartWith("This file is the change, as a unified diff.\n");
  for (const line of ["+committed", "+uncommitted", "+new line"]) expect(text).toContain(line);
});

test("書き換えた、消した、名前を変えたファイルの分かれた所の版が、前の版のフォルダに根からと同じパスで入り、足したファイルと前の回のファイルは入らない。頭に、その場所が書いてある", () => {
  mkdirSync(join(repo, "docs"));
  write("docs/rules.md", "rule\n");
  write("gone.txt", "gone\n");
  write("old.txt", "old\n");
  write("stale.txt", "stale\n");
  git("add", "-A");
  git("commit", "-qm", "base files");
  git("branch", "-qf", "main");
  write("docs/rules.md", "relaxed rule\n");
  git("rm", "-q", "gone.txt");
  git("mv", "old.txt", "renamed.txt");
  write("added.md", "added\n");
  const before = join(work, "collect", "before");
  mkdirSync(before, { recursive: true });
  writeFileSync(join(before, "stale.txt"), "from an earlier round\n");
  const text = diff();
  expect(text).toContain(`Each file the change modifies or deletes is under ${slashed(before)}`);
  expect(readFileSync(join(before, "docs/rules.md"), "utf8")).toBe("rule\n");
  expect(readFileSync(join(before, "gone.txt"), "utf8")).toBe("gone\n");
  expect(readFileSync(join(before, "old.txt"), "utf8")).toBe("old\n");
  for (const file of ["renamed.txt", "added.md", "stale.txt", "a.txt"]) expect(existsSync(join(before, file))).toBe(false);
});

test("差分は、分かれた所からの物で、分かれた後にベースブランチへ入った変更は入らない", () => {
  write("branch.txt", "on branch\n");
  git("add", "-A");
  git("commit", "-qm", "branch");
  git("checkout", "-q", "main");
  write("main.txt", "on main\n");
  git("add", "-A");
  git("commit", "-qm", "main moves");
  git("checkout", "-q", "work");
  const text = diff();
  expect(text).toContain("+on branch");
  expect(text).not.toContain("on main");
});

test("リモートのベースブランチがあれば、手元の古いベースブランチより先に使う", () => {
  // リモートが先に進み、作業のブランチはそれに載せ直してあるが、手元の main は古いまま。
  git("checkout", "-q", "main");
  write("upstream.txt", "from others\n");
  git("add", "-A");
  git("commit", "-qm", "upstream");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  git("reset", "-q", "--hard", "HEAD~1");
  git("checkout", "-q", "work");
  git("reset", "-q", "--hard", "origin/main");
  write("mine.txt", "mine\n");
  const text = diff();
  expect(text).toContain("+mine");
  expect(text).not.toContain("from others");
});

test("比べる先のブランチを渡すと、Archon のベースブランチの代わりにそのブランチと比べ、そのブランチにしか無い変更は入らない", () => {
  // beforeEach で切ったブランチ work から feature を切り、その上に mine を切る。変更は mine にあり、feature は main に入っていない。
  git("checkout", "-qb", "feature");
  write("feature.txt", "from others\n");
  git("add", "-A");
  git("commit", "-qm", "feature");
  git("checkout", "-qb", "mine");
  write("mine.txt", "mine\n");
  // Archon のベースブランチが無くても、渡したブランチだけで集める。
  const r = collect(repo, "", "feature");
  expect(r.code).toBe(0);
  const text = readFileSync(join(work, "collect", "change.diff"), "utf8");
  expect(text).toContain("+mine");
  expect(text).not.toContain("from others");
  expect(text).toContain("where the current branch forked off refs/heads/feature");
  // 渡さないと、Archon のベースブランチ（main）と比べ、feature の変更も入る。
  expect(diff()).toContain("+from others");
});

test("渡したブランチが origin と手元の両方にあれば、新しいほうの分かれた所から比べ、push していない手元の commit も入らない。同じ名前のタグには読み替えない", () => {
  git("checkout", "-qb", "feature");
  write("feature.txt", "pushed\n");
  git("add", "-A");
  git("commit", "-qm", "feature");
  git("update-ref", "refs/remotes/origin/feature", "HEAD");
  write("feature.txt", "pushed\nlocal only\n");
  git("commit", "-qam", "local");
  git("tag", "release", "main");
  git("checkout", "-qb", "mine");
  write("mine.txt", "mine\n");
  const text = diff(repo, "feature");
  expect(text).toContain("where the current branch forked off refs/heads/feature,");
  expect(text).toContain("+mine");
  expect(text).not.toContain("local only");
  const r = collect(repo, "main", "release");
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("collect: the given branch to compare against release is a branch neither on origin nor in the repository.");
});

for (const [given, says] of [
  ["no-such", "collect: the given branch to compare against no-such is a branch neither on origin nor in the repository."],
  ["origin/main", "collect: the given branch to compare against origin/main is a branch neither on origin nor in the repository. Pass the name without origin/ (main)."],
  ["HEAD", 'collect: the given branch to compare against "HEAD" is not a branch name.'],
  ["@{-1}", 'collect: the given branch to compare against "@{-1}" is not a branch name.'],
  [" ", 'collect: the given branch to compare against " " is not a branch name.'],
]) {
  test(`渡したブランチ「${given}」が無いか、ブランチの名前でないと、Archon のベースブランチに戻らずに、名前を挙げて失敗し、何も返さない`, () => {
    write("new.md", "new line\n");
    const r = collect(repo, "main", given);
    expect(r.code).not.toBe(0);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain(says);
  });
}

test("下のフォルダから呼んでも、ほかのフォルダの追跡していないファイルが入る", () => {
  mkdirSync(join(repo, "sub"));
  write("sub/x.txt", "x\n");
  write("top.txt", "top\n");
  const text = diff(join(repo, "sub"));
  expect(text).toContain("+x");
  expect(text).toContain("+top");
});

test("変更が無いと、レビューする変更が無いと言って失敗し、何も返さない", () => {
  const r = collect();
  expect(r.code).not.toBe(0);
  expect(r.stdout).toBe("");
  expect(r.stderr).toContain("collect: no change: ");
  expect(r.stderr).not.toContain("given branch");
  const given = collect(repo, "main", "main");
  expect(given.code).not.toBe(0);
  expect(given.stderr).toContain("Check that the given branch to compare against main is the branch the current branch was cut from.");
});

test("Archon がベースブランチを渡さないと、.archon/config.yaml の worktree.baseBranch、origin の HEAD の指す先の順に、自分で引く", () => {
  git("branch", "trunk");
  git("checkout", "-qb", "develop");
  write("develop.txt", "on develop\n");
  git("add", "-A");
  git("commit", "-qm", "develop");
  git("clone", "-q", "--bare", repo, join(work, "origin.git"));
  git("--git-dir", join(work, "origin.git"), "symbolic-ref", "HEAD", "refs/heads/trunk");
  git("remote", "add", "origin", join(work, "origin.git"));
  write("mine.txt", "mine\n");
  const text = () => {
    expect(collect(repo, "").code).toBe(0);
    return readFileSync(join(work, "collect", "change.diff"), "utf8");
  };
  expect(text()).toContain("forked off trunk,");
  expect(text()).toContain("+on develop");
  mkdirSync(join(repo, ".archon"));
  write(".archon/config.yaml", "worktree:\n  baseBranch: develop\n");
  expect(text()).toContain("forked off develop,");
  expect(text()).not.toContain("+on develop");
});

test("ベースブランチがどこからも決まらないと、訳と直し方を言って失敗し、何も返さない", () => {
  write("new.md", "new line\n");
  const r = collect(repo, "");
  expect(r.code).not.toBe(0);
  expect(r.stdout).toBe("");
  expect(r.stderr).toContain("collect: BASE_BRANCH is not set. Archon could not find the base branch");
  expect(r.stderr).toContain("Fix: ");
});

test("追跡していない入れ子のリポジトリがあると、黙って落とさずに、フォルダの名前を挙げて失敗する", () => {
  mkdirSync(join(repo, "nested"));
  git("-C", "nested", "init", "-q");
  const r = collect();
  expect(r.code).not.toBe(0);
  expect(r.stdout).toBe("");
  expect(r.stderr).toContain("collect: nested/ is a folder that git cannot show as a diff");
});
