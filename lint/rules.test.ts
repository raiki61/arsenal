// 検査の定義（rules.ts）を確かめる。確かめ方は、次の 3 つだけにする。足す前に、下の cases に例を足すだけで済まないかを調べる。
//   1. 例のファイルを調べた結果の全部が、例に書いた期待と一致する（失敗するはずの例が失敗し、通るはずの例が通る）
//   2. 定義の名前ごとに、違反する例が 1 つはある
//   3. 行数の上限は、上限ちょうどが通り、1 行超えると失敗する
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { check, rules } from "./rules";

// 例のファイルを一時のリポジトリに置いて、検査にかける。返すのは、場所と定義の名前まで（文面は比べない）。
function checkTree(files: Record<string, string>): string[] {
  const root = mkdtempSync(join(tmpdir(), "lint-"));
  try {
    Bun.spawnSync(["git", "init", "-q", root]);
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), text);
    }
    Bun.spawnSync(["git", "-C", root, "add", "-A"]);
    return check(root).map((error) => error.slice(0, error.indexOf("]") + 1));
  } finally {
    rmSync(root, { recursive: true });
  }
}

// 例。file に text を置くと、errors のとおりに報告される。見落としが見つかったら、テストを足さずに、ここに例を足す。
const plugin = JSON.stringify({ entrypoints: { wf: "wf/wf.yaml" } });
const cases: { file: string; text: string; errors: string[] }[] = [
  { file: "facets/bad.sh", text: "# コード\n", errors: ["facets/bad.sh: error[content-is-not-code]"] },
  { file: "core/bad.sh", text: "# TypeScript 以外\n", errors: ["core/bad.sh: error[code-is-typescript]"] },
  { file: "core/bun.lock", text: "{}\n", errors: [] },
  { file: ".shared/scripts/config.ts", text: "export const env = { CLAUDE_CONFIG_DIR };\n", errors: [".shared/scripts/config.ts:1: error[config-dir-not-set]"] },
  { file: "launch/arsenal.test.ts", text: "export {};\n", errors: [] },
  { file: "facets/holes.md", text: "差分は {{diff}} を見ること。\n", errors: ["facets/holes.md:1: error[facet-no-holes]"] },
  // ワークフローのフォルダは、archon-plugin.json の entrypoints から求める。
  { file: "archon-plugin.json", text: plugin, errors: [] },
  { file: "wf/bad.sh", text: "# 宣言したワークフローのフォルダも、アダプターである\n", errors: ["wf/bad.sh: error[code-is-typescript]"] },
  {
    file: "wf/wf.yaml",
    text: "name: wf\nnodes:\n  - id: x\n    output_format: { type: object, properties: { a: { type: string } } }\n",
    errors: ["wf/wf.yaml（x）: error[output-format-matches-schema]"],
  },
  { file: "schemas/x.output.schema.json", text: '{ "type": "object", "properties": { "a": { "type": "number" } } }', errors: [] },
  { file: "steps/x.json", text: '{ "output_contract": "c" }', errors: [] },
  // 拾うのは「- `名前`:」の行だけである。本文の中で触れた `other` は見ない（約束した書き方）。
  { file: "facets/output-contracts/c.md", text: "`other` に触れてよい。\n\n- `a`: ある。\n- `b`: 無い。\n", errors: ["facets/output-contracts/c.md:4: error[contract-fields-in-schema]"] },
  // 部品の `…` の語が、値の名前（steps の inputs、schemas のプロパティ名）だと失敗する。出力契約の部品は見ない。
  { file: "steps/y.json", text: '{ "inputs": ["change"] }', errors: [] },
  {
    file: "facets/instructions/i.md",
    text: "「入力」の節を読む。\n`change.diff_path` を読む。\n`a` に触れる。\n",
    errors: ["facets/instructions/i.md:2: error[parts-name-no-input]", "facets/instructions/i.md:3: error[parts-name-no-input]"],
  },
];
const expected = cases.flatMap((example) => example.errors);

test("例を調べた結果の全部が、期待と一致する", () => {
  const actual = checkTree(Object.fromEntries(cases.map((example) => [example.file, example.text])));
  expect(actual.sort()).toEqual([...expected].sort());
});

const sized = rules.filter((rule) => rule.maxLines !== undefined);

for (const id of new Set(rules.filter((rule) => rule.maxLines === undefined).map((rule) => rule.id))) {
  test(`${id}: 違反する例がある`, () => {
    expect(expected.filter((line) => line.endsWith(`error[${id}]`))).not.toBeEmpty();
  });
}

for (const rule of sized) {
  // 合計で数える検査は、ファイルを分けても数えることを確かめるために、2 本に分けて置く。
  const tree = (lines: number): Record<string, string> => {
    const first = rule.per === "dir" ? Math.floor(lines / 2) : 0;
    return { [`${rule.dir}/a.ts`]: "//\n".repeat(first), [`${rule.dir}/b.ts`]: "//\n".repeat(lines - first) };
  };
  const over = (lines: number) => checkTree(tree(lines)).filter((error) => error.endsWith(`error[${rule.id}]`));
  test(`${rule.id}: 上限ちょうどは通り、1 行超えると失敗する`, () => {
    expect(over(rule.maxLines)).toBeEmpty();
    expect(over(rule.maxLines + 1)).toHaveLength(1);
  });
}
