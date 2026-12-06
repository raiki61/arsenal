import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const repo = join(import.meta.dir, "..");
const TOKEN = "test-token-0000";
const FAKE_ARCHON = `#!/bin/sh
dir=$(dirname "$0")
if [ "$1" = "--version" ]; then
  echo "Archon CLI $(cat "$dir/version")"
  echo "Platform: test"
  exit 0
fi
for a in "$@"; do echo "arg=$a"; done
echo "CLAUDE_CONFIG_DIR=$CLAUDE_CONFIG_DIR"
echo "ARCHON_HOME=$ARCHON_HOME"
env | sed 's/=.*//' | sed 's/^/name=/'
exit 0
`;

let tmp: string;
let home: string;
let bin: string;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "launch-"));
  home = join(tmp, "home");
  bin = join(tmp, "bin");
  mkdirSync(home);
  mkdirSync(bin);
  writeFileSync(join(bin, "archon"), FAKE_ARCHON);
  chmodSync(join(bin, "archon"), 0o755);
  writeFileSync(join(bin, "version"), readFileSync(join(repo, "ARCHON_VERSION"), "utf8").split("\n")[0] as string);
});
afterEach(() => rmSync(tmp, { recursive: true }));

async function launch(args: string[], extra: Record<string, string> = {}, token: string | null = TOKEN, cwd = repo) {
  const env: Record<string, string> = { PATH: `${bin}:${process.env.PATH}`, HOME: home, ...extra };
  if (token !== null) env.CLAUDE_CODE_OAUTH_TOKEN = token;
  const child = Bun.spawn([process.execPath, join(repo, "launch/arsenal.ts"), ...args], { env, cwd, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  const pick = (prefix: string) =>
    stdout
      .split("\n")
      .filter((l) => l.startsWith(prefix))
      .map((l) => l.slice(prefix.length));
  return { stdout, stderr, code, pick };
}

const dedicated = () => join(home, ".arsenal");

// 仕様の 8 章の 1 と 2。あわせて、通す環境変数を決めた名前に絞ること（仕様の 3 章）。
test("設定フォルダと Archon のホームが専用フォルダを指し、呼び出し元の環境変数は引き継がれない", async () => {
  const r = await launch(["status"], { CLAUDE_CONFIG_DIR: "/elsewhere", SECRET_FOO: "1", HTTPS_PROXY: "http://p" });
  expect(r.pick("CLAUDE_CONFIG_DIR=")).toEqual([join(dedicated(), "claude-config-arsenal")]);
  expect(r.pick("ARCHON_HOME=")).toEqual([join(dedicated(), "archon-home")]);
  expect(r.pick("name=")).toContain("HTTPS_PROXY");
  expect(r.pick("name=")).not.toContain("SECRET_FOO");
  expect(r.pick("name=")).not.toContain("NO_PROXY");
});

test("専用の設定は、起動のたびに正本で上書きされ、書き込みの禁止は対象が arsenal のときだけ残る", async () => {
  const canonical = JSON.parse(readFileSync(join(repo, "launch/settings.json"), "utf8"));
  const other = join(tmp, "other");
  mkdirSync(other);
  Bun.spawnSync(["git", "init", "-q", other]);
  for (const [cwd, dir, deny] of [
    [repo, "claude-config-arsenal", canonical.permissions.deny],
    [other, "claude-config", undefined],
  ]) {
    const target = join(dedicated(), dir, "settings.json");
    mkdirSync(join(dedicated(), dir), { recursive: true });
    writeFileSync(target, "{}");
    const r = await launch(["status"], {}, TOKEN, cwd);
    expect(r.pick("CLAUDE_CONFIG_DIR=")).toEqual([join(dedicated(), dir)]);
    expect(JSON.parse(readFileSync(target, "utf8")).permissions.deny).toEqual(deny);
  }
});

test("workflow run 以外では、引数が変わらずに渡る", async () => {
  for (const args of [
    ["status", "--foo", "a b"],
    ["workflow", "list"],
  ]) {
    expect((await launch(args)).pick("arg=")).toEqual(args);
  }
});

test("認証の値が無いと、auth-missing で終了し、Archon は起動されない", async () => {
  const r = await launch(["status"], {}, null);
  expect(r.code).toBe(1);
  expect(r.stderr).toStartWith("launch: auth-missing: ");
  expect(r.stdout).toBe("");
});

test("認証の値は、出力にも引数にも現れない", async () => {
  const r = await launch(["status"]);
  expect(r.stdout + r.stderr).not.toContain(TOKEN);
  expect(r.pick("name=")).toContain("CLAUDE_CODE_OAUTH_TOKEN");
});

test("版が違うと、version-mismatch で終了し、起動しない", async () => {
  writeFileSync(join(bin, "version"), "v0.0.1");
  const r = await launch(["status"]);
  expect(r.code).toBe(1);
  expect(r.stderr).toStartWith("launch: version-mismatch: ");
  expect(r.stdout).toBe("");
});

test("workflow run のとき、2 つが足され、ほかは変わらない", async () => {
  const added = ["--workflow-source", repo, "--config", join(repo, "launch/archon-config.yaml")];
  for (const [args, expected] of [
    [
      ["workflow", "run", "foo", "--input", "x"],
      ["workflow", "run", "foo", "--input", "x", ...added],
    ],
    [
      ["workflow", "run", "foo", "--", "text"],
      ["workflow", "run", "foo", ...added, "--", "text"],
    ],
  ]) {
    expect((await launch(args as string[])).pick("arg=")).toEqual(expected as string[]);
  }
});
