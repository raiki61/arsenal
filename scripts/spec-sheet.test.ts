// 仕様を 1 枚に書くスクリプト（spec-sheet.ts）のテスト。テストはスクリプトの隣に置く（方式設計書の「置き場と依存の向き」）。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "spec-sheet-"));
});
afterEach(() => rmSync(dir, { recursive: true }));
const run = (env: Record<string, string>) => Bun.spawnSync([process.execPath, join(import.meta.dir, "spec-sheet.ts")], { env: { PATH: process.env.PATH ?? "", ARTIFACTS_DIR: dir, ...env } });
const inputs = {
  INPUTS_RULES: JSON.stringify({ rules: [{ where: "map", rule: "At 900px wide, every card name stays readable.", why: "The map shrank to dots." }] }),
  INPUTS_VERDICT: JSON.stringify({ done: false, fix: [{ key: "header", severity: "high", problem: "Numbers overlap." }], rest: [], not_seen: [] }),
  INPUTS_IMAGES: JSON.stringify({ images: [{ scene: "top", path: "/a/top.png" }] }),
  INPUTS_PROTOTYPE: "/a/copy/page.html",
};

test("頭に断りを 1 か所置き、決まり・残る重い問題・最後の画・試作のパスを 1 枚に書く", () => {
  const r = run(inputs);
  expect(r.exitCode).toBe(0);
  const out = JSON.parse(r.stdout.toString());
  expect(out).toEqual({ spec: join(dir, "spec", "spec.md"), done: false, prototype: "/a/copy/page.html" });
  const text = readFileSync(out.spec, "utf8");
  expect(text.indexOf("土台にしない")).toBeLessThan(text.indexOf("## 決まり"));
  for (const s of ["- map: At 900px wide", "[high] header: Numbers overlap.", "- top: /a/top.png", "/a/copy/page.html"]) expect(text).toContain(s);
});

test("入力が欠けたら、名前を出して失敗する", () => {
  const { INPUTS_RULES: _, ...rest } = inputs;
  expect(run(rest).stderr.toString()).toContain("INPUTS_RULES is not set");
});
