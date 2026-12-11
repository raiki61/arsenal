// 依存を並べるスクリプト（list-deps.ts）のテスト。使い捨てのリポジトリに、マニフェストを置いて動かす。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let repo: string;
const env = () => ({ PATH: process.env.PATH ?? "", HOME: repo, GIT_CONFIG_NOSYSTEM: "1" });
const write = (file: string, text: string) => writeFileSync(join(repo, file), text);
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "list-deps-"));
  Bun.spawnSync(["git", "init", "-q"], { cwd: repo, env: env() });
});
afterEach(() => rmSync(repo, { recursive: true }));
function run() {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "list-deps.ts")], { cwd: repo, env: env() });
  return { code: child.exitCode, out: child.exitCode === 0 ? JSON.parse(child.stdout.toString()) : null, stderr: child.stderr.toString() };
}

test("追跡しているマニフェストの直の依存を、名前、版、どこの物かと一緒に並べる", () => {
  mkdirSync(join(repo, "web"));
  write("web/package.json", JSON.stringify({ dependencies: { hono: "^4.0.0" }, devDependencies: { vitest: "^2.0.0" } }));
  write("pyproject.toml", '[project]\nname = "x"\ndependencies = [\n  "requests>=2.31",\n  "pydantic[email]==2.7",\n]\n[tool.x]\ndependencies = ["not-this"]\n');
  write("go.mod", "module example.com/x\n\nrequire (\n\tgithub.com/nats-io/nats.go v1.31.0\n)\n");
  Bun.spawnSync(["git", "add", "-A"], { cwd: repo, env: env() });
  const { out } = run();
  const by = Object.fromEntries(out.deps.map((d: { name: string }) => [d.name, d]));
  expect(Object.keys(by).sort()).toEqual(["github.com/nats-io/nats.go", "hono", "pydantic", "requests", "vitest"]);
  expect(by.hono).toEqual({ name: "hono", version: "^4.0.0", ecosystem: "npm" });
  expect(by.requests.version).toBe(">=2.31");
  expect(by["github.com/nats-io/nats.go"].version).toBe("v1.31.0");
  expect(out.notes).toEqual([]);
});

test("マニフェストが 1 つも無ければ、空の一覧と、その訳を返す", () => {
  const { out } = run();
  expect(out.deps).toEqual([]);
  expect(out.notes[0]).toContain("No manifest");
});

test("go.mod の置き換えた依存と間接の依存、npm の別名の依存も外し、pyproject.toml から 1 つも読めなければ訳を書く", () => {
  write(
    "go.mod",
    "module example.com/x\n\nrequire (\n\tgithub.com/a/kept v1.0.0\n\tgithub.com/a/indirect v1.0.0 // indirect\n\tgithub.com/a/swapped v1.0.0\n)\n\nreplace github.com/a/swapped => ../swapped\n",
  );
  write("package.json", JSON.stringify({ dependencies: { alias: "npm:other@1.0.0" } }));
  write("pyproject.toml", '[project]\nname = "x"\n');
  Bun.spawnSync(["git", "add", "-A"], { cwd: repo, env: env() });
  const { out } = run();
  expect(out.deps.map((d: { name: string }) => d.name)).toEqual(["github.com/a/kept"]);
  expect(out.notes).toEqual(["2 local, VCS, aliased, replaced or own dependencies are left out.", "pyproject.toml: no dependency could be read from [project] dependencies."]);
});

test("版がローカル、VCS、workspace の形の依存と、追跡しているマニフェスト自身の名前の依存は、外に出さずに外した数を書く", () => {
  write(
    "package.json",
    JSON.stringify({ name: "@acme/app", dependencies: { "@acme/core": "workspace:*", "@acme/app": "1.0.0", lib: "file:../lib", priv: "git+ssh://git@example.com/x.git", hono: "^4.0.0" } }),
  );
  Bun.spawnSync(["git", "add", "-A"], { cwd: repo, env: env() });
  const { out } = run();
  expect(out.deps.map((d: { name: string }) => d.name)).toEqual(["hono"]);
  expect(out.notes).toEqual(["4 local, VCS, aliased, replaced or own dependencies are left out."]);
});

test("git が失敗したら（リポジトリの外）、マニフェストが無いと読まずに失敗する", () => {
  rmSync(join(repo, ".git"), { recursive: true });
  const r = run();
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("git rev-parse");
});
