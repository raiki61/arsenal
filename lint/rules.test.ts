// 定義 1 件につき、違反する例を 1 つだけ確かめる。違反する例は lint/fixtures/ に置いてある。
import { expect, test } from "bun:test";
import { check, rules } from "./rules";

const errors = check(`${import.meta.dir}/fixtures`);

for (const rule of rules) {
  test(`${rule.id}: ${rule.dir}/ の違反する例で失敗する`, () => {
    expect(errors.filter((error) => error.startsWith(rule.dir) && error.includes(`error[${rule.id}]`))).not.toBeEmpty();
  });
}

// 例の YAML には、違反するステップ（review と、繰り返しの again）と、通るステップ（ok）を書いてある。
// 引用符つきの "fresh" を誤って落としたことがあるので、通るステップも確かめる。
test("ai-node-needs-fresh: 違反するステップだけが失敗する", () => {
  const found = errors.filter((error) => error.includes("error[ai-node-needs-fresh]")).map((error) => error.split(":")[0]);
  expect(found).toEqual([".archon/workflows/x/x.yaml（ステップ review）", ".archon/workflows/x/x.yaml（ステップ again）"]);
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
