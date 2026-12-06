// 定義 1 件につき、違反する例を 1 つ置き、その例で失敗することを確かめる。
// 中身の形を確かめる例は、lint/fixtures/ にファイルで置く。行数を確かめる例は、上限の値から、テストの中で作る。
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check, rules } from "./rules";

const found = (list: string[], rule: { id: string; dir: string }) => list.filter((error) => error.startsWith(rule.dir) && error.includes(`error[${rule.id}]`));

// lint/fixtures/ を調べた結果の全部（場所と、定義の名前）。違反する例を足したら、ここにも足す。
// 全部を比べるのは、通るはずの例（x.yaml のステップ ok など）が誤って失敗することも、同じテストで見つけるためである。
const expected = [
  "facets/bad.sh: error[content-is-not-code]",
  "runtime-notes/bad.sh: error[content-is-not-code]",
  "criteria/bad.sh: error[content-is-not-code]",
  "schemas/bad.sh: error[content-is-not-code]",
  "steps/bad.sh: error[content-is-not-code]",
  "core/bad.sh: error[code-is-typescript]",
  "launch/bad.sh: error[code-is-typescript]",
  ".archon/bad.sh: error[code-is-typescript]",
  "core/names.ts:1: error[core-no-runtime-names]",
  "core/upward.ts:1: error[core-no-upward-import]",
  "launch/upward.ts:1: error[launch-stands-alone]",
  ".archon/workflows/x/scripts/config.ts:1: error[config-dir-only-in-launch]",
  "facets/holes.md:1: error[facet-no-holes]",
  "runtime-notes/holes.md:1: error[facet-no-holes]",
  "criteria/holes.md:1: error[facet-no-holes]",
  ".archon/workflows/x/prompt.md:1: error[prompt-no-node-names]",
  ".archon/workflows/x/x.yaml（ステップ review）: error[ai-node-needs-fresh]",
  ".archon/workflows/x/x.yaml（ステップ again）: error[ai-node-needs-fresh]",
  // 読めない YAML を、調べないまま通さない。
  ".archon/workflows/x/broken.yaml: error[cannot-check]",
];

test("違反する例を調べた結果が、上の一覧と一致する", () => {
  const actual = check(`${import.meta.dir}/fixtures`).map((error) => error.slice(0, error.indexOf("]") + 1));
  expect(actual.sort()).toEqual([...expected].sort());
});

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
  test(`${rule.id}: ${rule.dir}/ に、違反する例がある`, () => {
    expect(found(expected, rule)).not.toBeEmpty();
  });
}

// リンク切れの検査の定義（.rumdl.toml）にも、違反する例を 1 つ置く。
// 設定のルール名を書き間違えると、rumdl は警告だけを出して成功するためである。
test("MD051・MD057: リンクの切れた文書で失敗する", () => {
  const run = Bun.spawnSync(["bunx", "rumdl", "check", "--no-exclude", "lint/fixtures/docs/broken-link.md"], { cwd: `${import.meta.dir}/..` });
  const output = run.stdout.toString() + run.stderr.toString();
  expect(run.exitCode).not.toBe(0);
  expect(output).toContain("MD051");
  expect(output).toContain("MD057");
});
