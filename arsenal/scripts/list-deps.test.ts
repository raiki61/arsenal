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
// 変えたパスを、collect と同じ形の差分の頭の行にして渡す（読むのはパスだけ）。
function run(changed: string[] = ["x.txt"]) {
  const diff = join(repo, "change.diff");
  writeFileSync(diff, `This file is the change.\n\n${changed.map((p) => `diff --git a/${p} b/${p}\n--- a/${p}\n+++ b/${p}\n`).join("")}`);
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "list-deps.ts")], { cwd: repo, env: { ...env(), INPUTS_DIFF_PATH: diff } });
  return { code: child.exitCode, out: child.exitCode === 0 ? JSON.parse(child.stdout.toString()) : null, stderr: child.stderr.toString() };
}

test("変えたファイルから根までの道にあるマニフェストの直の依存を、名前、版、どこの物かと一緒に並べる", () => {
  mkdirSync(join(repo, "web"));
  write("web/package.json", JSON.stringify({ dependencies: { hono: "^4.0.0" }, devDependencies: { vitest: "^2.0.0" } }));
  write("pyproject.toml", '[project]\nname = "x"\ndependencies = [\n  "requests>=2.31",\n  "pydantic[email]==2.7",\n]\n[tool.x]\ndependencies = ["not-this"]\n');
  write("go.mod", "module example.com/x\n\nrequire (\n\tgithub.com/nats-io/nats.go v1.31.0\n)\n");
  Bun.spawnSync(["git", "add", "-A"], { cwd: repo, env: env() });
  const { out } = run(["web/README.md"]);
  const by = Object.fromEntries(out.deps.map((d: { name: string }) => [d.name, d]));
  expect(Object.keys(by).sort()).toEqual(["github.com/nats-io/nats.go", "hono", "pydantic", "requests", "vitest"]);
  expect(by.hono).toEqual({ name: "hono", version: "^4.0.0", ecosystem: "npm" });
  expect(by.requests.version).toBe(">=2.31");
  expect(by["github.com/nats-io/nats.go"].version).toBe("v1.31.0");
  expect(out.notes).toEqual(["Dependencies come from the manifests on the way from the changed files up to the root: web/package.json, go.mod, pyproject.toml."]);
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
  expect(out.notes.slice(1)).toEqual(["2 local, VCS, aliased, replaced or own dependencies are left out.", "pyproject.toml: no dependency could be read from [project] dependencies."]);
});

test("版がローカル、VCS、workspace の形の依存と、追跡しているマニフェスト自身の名前の依存は、外に出さずに外した数を書く", () => {
  write(
    "package.json",
    JSON.stringify({ name: "@acme/app", dependencies: { "@acme/core": "workspace:*", "@acme/app": "1.0.0", lib: "file:../lib", priv: "git+ssh://git@example.com/x.git", hono: "^4.0.0" } }),
  );
  Bun.spawnSync(["git", "add", "-A"], { cwd: repo, env: env() });
  const { out } = run();
  expect(out.deps.map((d: { name: string }) => d.name)).toEqual(["hono"]);
  expect(out.notes.slice(1)).toEqual(["4 local, VCS, aliased, replaced or own dependencies are left out."]);
});

test("git が失敗したら（リポジトリの外）、マニフェストが無いと読まずに失敗する", () => {
  rmSync(join(repo, ".git"), { recursive: true });
  const r = run();
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("git rev-parse");
});

test("変えたファイルから根までの道にあるマニフェストだけを読み、横のパッケージの依存を混ぜない", () => {
  mkdirSync(join(repo, "web/src"), { recursive: true });
  mkdirSync(join(repo, "other"));
  write("package.json", JSON.stringify({ devDependencies: { tooling: "1.0.0" } }));
  write("web/package.json", JSON.stringify({ dependencies: { hono: "^4.0.0" } }));
  write("web/src/app.ts", "x\n");
  write("other/package.json", JSON.stringify({ dependencies: { unrelated: "1.0.0" } }));
  Bun.spawnSync(["git", "add", "-A"], { cwd: repo, env: env() });
  const { out } = run(["web/src/app.ts"]);
  expect(out.deps).toEqual([
    { name: "hono", version: "^4.0.0", ecosystem: "npm" },
    { name: "tooling", version: "1.0.0", ecosystem: "npm" },
  ]);
  expect(out.notes).toEqual(["Dependencies come from the manifests on the way from the changed files up to the root: web/package.json, package.json."]);
  // 中身の行に頭の行と同じ字があっても、パスに読まない（other/ を読むと unrelated が混ざる）。
  const fake = join(repo, "fake.diff");
  writeFileSync(fake, "diff --git a/web/src/app.ts b/web/src/app.ts\n--- a/web/src/app.ts\n+++ b/web/src/app.ts\n@@ -1 +1 @@\n--- a/other/x.ts\n+++ b/other/x.ts\n");
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "list-deps.ts")], { cwd: repo, env: { ...env(), INPUTS_DIFF_PATH: fake } });
  expect(JSON.parse(child.stdout.toString()).deps.map((d: { name: string }) => d.name)).toEqual(["hono", "tooling"]);
});

test("同じ名前の依存は、変えたファイルに近いマニフェストの版を残し、道に依存が無ければ全部のマニフェストから取って訳を書く", () => {
  mkdirSync(join(repo, "apps/web"), { recursive: true });
  mkdirSync(join(repo, "lib"));
  write("package.json", JSON.stringify({ name: "root" }));
  write("apps/web/package.json", JSON.stringify({ dependencies: { hono: "4.6.0" } }));
  write("lib/package.json", JSON.stringify({ dependencies: { hono: "3.0.0" } }));
  write("apps/web/a.ts", "x\n");
  Bun.spawnSync(["git", "add", "-A"], { cwd: repo, env: env() });
  expect(run(["apps/web/a.ts"]).out.deps).toEqual([{ name: "hono", version: "4.6.0", ecosystem: "npm" }]);
  const { out } = run(["README.md"]);
  expect(out.deps).toEqual([{ name: "hono", version: "4.6.0", ecosystem: "npm" }]);
  expect(out.notes[0]).toBe("The manifests on the way from the changed files up to the root (package.json) list no dependency, so these are the dependencies of every tracked manifest (3).");
});

test("差分から変えたパスを 1 つも読めなければ、全部のマニフェストに逃げずに失敗する", () => {
  write("package.json", JSON.stringify({ dependencies: { hono: "1.0.0" } }));
  Bun.spawnSync(["git", "add", "-A"], { cwd: repo, env: env() });
  const r = run([]);
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("no changed path could be read");
});

test("差分のファイルを渡されなければ、依存を読まずに失敗する", () => {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "list-deps.ts")], { cwd: repo, env: env() });
  expect(child.exitCode).not.toBe(0);
  expect(child.stderr.toString()).toContain("INPUTS_DIFF_PATH is not set");
});
