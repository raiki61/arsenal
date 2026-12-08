import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const source = join(import.meta.dir, "../..");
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
let repo: string;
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
  writeFileSync(join(bin, "version"), readFileSync(join(source, "ARCHON_VERSION"), "utf8").split("\n")[0] as string);
  // 起動スクリプトは、自分の置かれたリポジトリから展開する。テスト用の小さい置き場を持つ写しから起動する。
  repo = join(tmp, "repo");
  for (const path of ["ARCHON_VERSION", "engine"]) cpSync(join(source, path), join(repo, path), { recursive: true });
  for (const [file, text] of Object.entries({ "workflows/hello.yaml": "name: hello\n", "steps/greet.yaml": "name: step-greet\n", "facets/personas/friend.md": "# 友人\n" })) {
    mkdirSync(join(repo, file, ".."), { recursive: true });
    writeFileSync(join(repo, file), text);
  }
});
afterEach(() => rmSync(tmp, { recursive: true }));

async function launch(args: string[], extra: Record<string, string> = {}) {
  const env: Record<string, string> = { PATH: `${bin}:${process.env.PATH}`, HOME: home, CLAUDE_CODE_OAUTH_TOKEN: TOKEN, ...extra };
  const child = Bun.spawn([process.execPath, join(repo, "engine/launch/arsenal.ts"), ...args], { env, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  const pick = (prefix: string) =>
    stdout
      .split("\n")
      .filter((l) => l.startsWith(prefix))
      .map((l) => l.slice(prefix.length));
  return { stdout, stderr, code, pick };
}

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

test("workflow run のとき、展開先と設定の 2 つが足され、ほかは変わらない", async () => {
  for (const [args, before, after] of [
    [["workflow", "run", "foo", "--input", "x"], ["workflow", "run", "foo", "--input", "x"], []],
    [
      ["workflow", "run", "foo", "--", "text"],
      ["workflow", "run", "foo"],
      ["--", "text"],
    ],
  ] as [string[], string[], string[]][]) {
    const got = (await launch(args)).pick("arg=");
    const source = got[before.length + 1] as string;
    expect(got).toEqual([...before, "--workflow-source", source, "--config", join(repo, "engine/launch/archon-config.yaml"), ...after]);
    // 展開先は、ホームの ~/.arsenal/packs/ の下の、中身のハッシュの名前のフォルダで、パックの宣言がある。
    expect(source).toMatch(new RegExp(`^${join(home, ".arsenal/packs")}/[0-9a-f]{16}$`));
    expect(existsSync(join(source, "archon-plugin.json"))).toBe(true);
  }
  // 同じ中身で 2 回起動しても、展開先は 1 つである。
  expect(readdirSync(join(home, ".arsenal/packs"))).toHaveLength(1);
});

test("workflow run 以外では、展開しない", async () => {
  await launch(["workflow", "list"]);
  expect(existsSync(join(home, ".arsenal/packs"))).toBe(false);
});
