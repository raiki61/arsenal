// 作業ツリーのハッシュ（tree-hash.ts）のテスト。範囲を絞った呼び方と、全体の呼び方で、何を見て何を見ないかを確かめる。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { git as git_, treeHash } from "./tree-hash";

let repo: string;
let home: string;
let at: string;
const env = () => ({ PATH: process.env.PATH ?? "", HOME: home, GIT_CONFIG_NOSYSTEM: "1" });
const git = (...args: string[]) => Bun.spawnSync(["git", "-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { env: env() });
const write = (file: string, text: string) => {
  mkdirSync(join(repo, file, ".."), { recursive: true });
  writeFileSync(join(repo, file), text);
};
beforeEach(() => {
  at = process.cwd();
  repo = mkdtempSync(join(tmpdir(), "tree-hash-"));
  home = mkdtempSync(join(tmpdir(), "tree-hash-home-"));
  git("init", "-q", "-b", "main");
  write("kept/a.md", "a\n");
  write("free/b.ts", "b\n");
  git("add", "-A");
  git("commit", "-qm", "init");
  process.chdir(repo); // treeHash は、作業ツリーの根で呼ぶ
});
afterEach(() => {
  process.chdir(at);
  rmSync(repo, { recursive: true });
  rmSync(home, { recursive: true });
});

test("範囲を絞ると、範囲の外の書き換え、追跡していないファイル、commit では変わらない", () => {
  const before = treeHash(["kept"]);
  write("free/b.ts", "changed\n");
  write("free/new.ts", "new\n");
  git("add", "-A");
  git("commit", "-qm", "outside");
  expect(treeHash(["kept"])).toBe(before);
});

test("範囲を絞っても、範囲の中の書き換え、追跡していないファイルの中身、commit では変わる", () => {
  const start = treeHash(["kept"]);
  write("kept/new.md", "new\n");
  const added = treeHash(["kept"]);
  expect(added).not.toBe(start);
  write("kept/new.md", "new again\n");
  expect(treeHash(["kept"])).not.toBe(added);
  git("checkout", "--", ".");
  rmSync(join(repo, "kept/new.md"));
  write("kept/a.md", "committed\n");
  git("commit", "-qam", "inside");
  expect(treeHash(["kept"])).not.toBe(start);
});

test("全体を見る呼び方は、どこの書き換えでも、中身の無い commit でも変わる", () => {
  const start = treeHash();
  git("commit", "-q", "--allow-empty", "-m", "e");
  expect(treeHash()).not.toBe(start);
});

test("壊れたシンボリックリンクと、入れ子のリポジトリがあっても、ハッシュを返す", () => {
  symlinkSync("missing-target", join(repo, "kept/broken-link"));
  mkdirSync(join(repo, "kept/nested"));
  Bun.spawnSync(["git", "-C", join(repo, "kept/nested"), "init", "-q"], { env: env() });
  expect(treeHash(["kept"])).toBe(treeHash(["kept"]));
});

test("git は、許した終了コードなら出力を返し、ほかでは呼んだスクリプトの名前を頭に付けて投げる", () => {
  expect(git_(["grep", "-q", "no such text"], [0, 1], "who").toString()).toBe("");
  expect(() => git_(["grep", "-q", "no such text"], [0], "who")).toThrow(/^who: git grep -q no such text: /);
  expect(() => git_(["no-such-command"])).toThrow(/^git no-such-command: /);
});
