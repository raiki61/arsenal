// 定義 1 件につき、違反する例を 1 つだけ確かめる。
// 中身の形を確かめる例は、lint/fixtures/ にファイルで置く。行数を確かめる例は、上限の値から、テストの中で作る。
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check, rules } from "./rules";

const errors = check(`${import.meta.dir}/fixtures`);
const found = (list: string[], rule: { id: string; dir: string }) => list.filter((error) => error.startsWith(rule.dir) && error.includes(`error[${rule.id}]`));

// 合計で数える検査は、ファイルを分けても数えることを確かめるために、2 本に分けて置く。
function checkLines(dir: string, lines: number): string[] {
  const root = mkdtempSync(join(tmpdir(), "lint-lines-"));
  try {
    Bun.spawnSync(["git", "init", "-q", root]);
    mkdirSync(join(root, dir), { recursive: true });
    const half = Math.floor(lines / 2);
    writeFileSync(join(root, dir, "a.ts"), "//\n".repeat(half));
    writeFileSync(join(root, dir, "b.ts"), "//\n".repeat(lines - half));
    return check(root);
  } finally {
    rmSync(root, { recursive: true });
  }
}

for (const rule of rules) {
  if ("maxLines" in rule) {
    // 1 本ごとに数える検査では、2 本に分けると、上限の 2 倍で、1 本が上限ちょうどになる。
    const limit = rule.per === "file" ? rule.maxLines * 2 : rule.maxLines;
    test(`${rule.id}: 上限ちょうどは通り、1 行超えると失敗する`, () => {
      expect(found(checkLines(rule.dir, limit), rule)).toBeEmpty();
      expect(found(checkLines(rule.dir, limit + 1), rule)).toHaveLength(1);
    });
    continue;
  }
  test(`${rule.id}: ${rule.dir}/ の違反する例で失敗する`, () => {
    expect(found(errors, rule)).not.toBeEmpty();
  });
}

// 例の YAML には、違反するステップ（review と、繰り返しの again）と、通るステップ（ok）を書いてある。
// 引用符つきの "fresh" を誤って落としたことがあるので、通るステップも確かめる。
test("ai-node-needs-fresh: 違反するステップだけが失敗する", () => {
  const steps = errors.filter((error) => error.includes("error[ai-node-needs-fresh]")).map((error) => error.split(":")[0]);
  expect(steps).toEqual([".archon/workflows/x/x.yaml（ステップ review）", ".archon/workflows/x/x.yaml（ステップ again）"]);
});

// リンク切れの検査の定義（.rumdl.toml）にも、違反する例を 1 つ置く。
// 設定のルール名を書き間違えると、rumdl は警告だけを出して成功するためである。
test("MD051・MD057: リンクの切れた文書で失敗する", () => {
  const run = Bun.spawnSync(["bunx", "rumdl", "check", "--no-exclude", "lint/fixtures/docs/broken-link.md"], { cwd: `${import.meta.dir}/..` });
  const output = run.stdout.toString() + run.stderr.toString();
  expect(run.exitCode).not.toBe(0);
  expect(output).toContain("MD051");
  expect(output).toContain("MD057");
});

// 読めない YAML を、調べないまま通さないことを確かめる。
test("cannot-check: nodes が配列でない YAML で失敗する", () => {
  expect(errors.filter((error) => error.startsWith(".archon/workflows/x/broken.yaml: error[cannot-check]"))).toHaveLength(1);
});
