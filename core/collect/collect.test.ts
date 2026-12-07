// 差分を集める本体を、一時の git リポジトリで動かして確かめる。ワークフローの例（fixtures）は、このノードを差し替えるので、ここの処理は通らない。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collect } from "./collect";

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
test("追跡していない新しいファイルも、差分のファイルに入る。ファイルの頭に、何の差分かが書いてある", () => {
  writeFileSync(join(repo, "new.md"), "new line\n");
  const diff = readFileSync(collect(repo, "main", work).diff_path, "utf8");
  expect(diff).toStartWith("This file is the change under review, as a unified diff.\n");
  expect(diff).toContain("+new line");
});

test("変更が無いと、レビューする変更が無いと言って失敗する", () => {
  expect(() => collect(repo, "main", work)).toThrow(/^collect: no change to review: /);
});
