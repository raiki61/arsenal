// 依存を並べるスクリプト（list-deps.ts）のテスト。使い捨てのリポジトリに、マニフェストと、差分が触ったコードを置いて動かす。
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
function run(diff: string) {
  write("change.diff", diff);
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "list-deps.ts")], { cwd: repo, env: { ...env(), INPUTS_DIFF: join(repo, "change.diff") } });
  return { code: child.exitCode, out: child.exitCode === 0 ? JSON.parse(child.stdout.toString()) : null, stderr: child.stderr.toString() };
}

test("追跡しているマニフェストの直の依存を並べ、差分が触ったコードが読み込む物に印を付ける", () => {
  mkdirSync(join(repo, "web"));
  write("web/package.json", JSON.stringify({ dependencies: { hono: "^4.0.0" }, devDependencies: { vitest: "^2.0.0" } }));
  write("pyproject.toml", '[project]\nname = "x"\ndependencies = [\n  "requests>=2.31",\n  "pydantic[email]==2.7",\n]\n[tool.x]\ndependencies = ["not-this"]\n');
  write("go.mod", "module example.com/x\n\nrequire (\n\tgithub.com/nats-io/nats.go v1.31.0\n)\n");
  write("web/app.ts", 'import { Hono } from "hono";\n');
  write("job.py", "import requests\n");
  Bun.spawnSync(["git", "add", "-A"], { cwd: repo, env: env() });
  const { out } = run("diff --git a/web/app.ts b/web/app.ts\ndiff --git a/job.py b/job.py\n");
  const by = Object.fromEntries(out.deps.map((d: { name: string }) => [d.name, d]));
  expect(Object.keys(by).sort()).toEqual(["github.com/nats-io/nats.go", "hono", "pydantic", "requests", "vitest"]);
  expect(by.hono).toEqual({ name: "hono", version: "^4.0.0", ecosystem: "npm", imported_by_touched: true });
  expect(by.requests.imported_by_touched).toBe(true);
  expect(by.requests.version).toBe(">=2.31");
  expect(by.vitest.imported_by_touched).toBe(false);
  expect(by["github.com/nats-io/nats.go"].version).toBe("v1.31.0");
  expect(out.notes).toEqual([]);
});

test("マニフェストが 1 つも無ければ、空の一覧と、その訳を返す", () => {
  const { out } = run("diff --git a/a.ts b/a.ts\n");
  expect(out.deps).toEqual([]);
  expect(out.notes[0]).toContain("No manifest");
});

test("版がローカル、VCS、workspace の形の依存と、追跡しているマニフェスト自身の名前の依存は、外に出さずに外した数を書く", () => {
  write(
    "package.json",
    JSON.stringify({ name: "@acme/app", dependencies: { "@acme/core": "workspace:*", "@acme/app": "1.0.0", lib: "file:../lib", priv: "git+ssh://git@example.com/x.git", hono: "^4.0.0" } }),
  );
  Bun.spawnSync(["git", "add", "-A"], { cwd: repo, env: env() });
  const { out } = run("");
  expect(out.deps.map((d: { name: string }) => d.name)).toEqual(["hono"]);
  expect(out.notes).toEqual(["4 local, VCS or own dependencies are left out."]);
});
