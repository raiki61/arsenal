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

async function launch(args: string[], extra: Record<string, string> = {}) {
  const env: Record<string, string> = { PATH: `${bin}:${process.env.PATH}`, HOME: home, CLAUDE_CODE_OAUTH_TOKEN: TOKEN, ...extra };
  const child = Bun.spawn([process.execPath, join(repo, "launch/arsenal.ts"), ...args], { env, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  const pick = (prefix: string) =>
    stdout
      .split("\n")
      .filter((l) => l.startsWith(prefix))
      .map((l) => l.slice(prefix.length));
  return { stdout, stderr, code, pick };
}

// 仕様の 8 章の 1 と 2。
test("Archon のホームだけが専用フォルダを指し、呼び出し元の環境変数は、設定フォルダと認証を含めて、そのまま渡る", async () => {
  const r = await launch(["status"], { CLAUDE_CONFIG_DIR: "/elsewhere", ARCHON_HOME: "/callers", ANTHROPIC_API_KEY: "k", HTTPS_PROXY: "http://p" });
  expect(r.pick("ARCHON_HOME=")).toEqual([join(home, ".arsenal/archon-home")]);
  expect(r.pick("CLAUDE_CONFIG_DIR=")).toEqual(["/elsewhere"]);
  for (const name of ["CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_API_KEY", "HTTPS_PROXY"]) expect(r.pick("name=")).toContain(name);
});

test("workflow run 以外では、引数が変わらずに渡る", async () => {
  for (const args of [
    ["status", "--foo", "a b"],
    ["workflow", "list"],
  ]) {
    expect((await launch(args)).pick("arg=")).toEqual(args);
  }
});

test("認証の値は、出力にも引数にも現れない", async () => {
  const r = await launch(["status"]);
  expect(r.stdout + r.stderr).not.toContain(TOKEN);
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
