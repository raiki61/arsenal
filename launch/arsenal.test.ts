import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
echo called >> "$dir/calls"
for a in "$@"; do echo "arg=$a"; done
echo "CLAUDE_CONFIG_DIR=$CLAUDE_CONFIG_DIR"
echo "ARCHON_HOME=$ARCHON_HOME"
env | sed 's/=.*//' | sed 's/^/name=/'
[ -f "$dir/exit" ] && exit "$(cat "$dir/exit")"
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

async function launch(args: string[], extra: Record<string, string> = {}, token: string | null = TOKEN) {
  const env: Record<string, string> = { PATH: `${bin}:${process.env.PATH}`, HOME: home, ...extra };
  if (token !== null) env.CLAUDE_CODE_OAUTH_TOKEN = token;
  const child = Bun.spawn([process.execPath, join(repo, "launch/arsenal.ts"), ...args], { env, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  const lines = stdout.split("\n");
  const pick = (prefix: string) => lines.filter((l) => l.startsWith(prefix)).map((l) => l.slice(prefix.length));
  return { stdout, stderr, code, args: pick("arg="), names: pick("name="), pick };
}

const dedicated = () => join(home, ".arsenal");

test("設定フォルダと Archon のホームが、専用フォルダを指す", async () => {
  const r = await launch(["status"]);
  expect(r.pick("CLAUDE_CONFIG_DIR=")).toEqual([join(dedicated(), "claude-config")]);
  expect(r.pick("ARCHON_HOME=")).toEqual([join(dedicated(), "archon-home")]);
});

test("呼び出し元の CLAUDE_CONFIG_DIR は引き継がれない", async () => {
  const r = await launch(["status"], { CLAUDE_CONFIG_DIR: "/elsewhere" });
  expect(r.pick("CLAUDE_CONFIG_DIR=")).toEqual([join(dedicated(), "claude-config")]);
});

test("専用の設定は、起動のたびに正本で上書きされる", async () => {
  const target = join(dedicated(), "claude-config/settings.json");
  mkdirSync(join(dedicated(), "claude-config"), { recursive: true });
  writeFileSync(target, "{}");
  await launch(["status"]);
  expect(readFileSync(target, "utf8")).toBe(readFileSync(join(repo, "launch/settings.json"), "utf8"));
});

test("workflow run 以外では、引数が変わらずに渡る", async () => {
  for (const args of [
    ["status", "--foo", "a b"],
    ["workflow", "list"],
  ]) {
    expect((await launch(args)).args).toEqual(args);
  }
});

test("認証の値が無いと、auth-missing で終了し、Archon は呼ばれない", async () => {
  for (const token of [null, ""]) {
    const r = await launch(["status"], {}, token);
    expect(r.code).toBe(1);
    expect(r.stderr).toStartWith("launch: auth-missing: ");
    expect(existsSync(join(bin, "calls"))).toBeFalse();
  }
});

test("認証の値は、出力にも引数にも現れない", async () => {
  const ok = await launch(["status"]);
  const ng = await launch(["status"], {}, null);
  for (const r of [ok, ng]) {
    expect(r.stdout + r.stderr).not.toContain(TOKEN);
    expect(r.args.join("\n")).not.toContain(TOKEN);
  }
  expect(ok.names).toContain("CLAUDE_CODE_OAUTH_TOKEN");
});

test("版が違うと、version-mismatch で終了し、起動しない", async () => {
  writeFileSync(join(bin, "version"), "v0.0.1");
  const r = await launch(["status"]);
  expect(r.code).toBe(1);
  expect(r.stderr).toStartWith("launch: version-mismatch: ");
  expect(existsSync(join(bin, "calls"))).toBeFalse();
});

test("workflow run のとき、2 つが後ろに足され、ほかは変わらない", async () => {
  const r = await launch(["workflow", "run", "foo", "--input", "x"]);
  expect(r.args).toEqual(["workflow", "run", "foo", "--input", "x", "--workflow-source", repo, "--config", join(repo, "launch/archon-config.yaml")]);
});

test("通す名前だけが渡り、呼び出し元に無い名前は作られない", async () => {
  const r = await launch(["status"], { SECRET_FOO: "1", HTTPS_PROXY: "http://p", https_proxy: "http://p" });
  expect(r.names).not.toContain("SECRET_FOO");
  expect(r.names).toContain("HTTPS_PROXY");
  expect(r.names).toContain("https_proxy");
  expect(r.names).not.toContain("NO_PROXY");
});

test("Archon の終了コードを、そのまま返す", async () => {
  writeFileSync(join(bin, "exit"), "3");
  expect((await launch(["status"])).code).toBe(3);
});
