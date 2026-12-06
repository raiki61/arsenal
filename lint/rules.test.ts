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
    return check(root).map((error) => error.slice(0, error.indexOf("]") + 1));
  } finally {
    rmSync(root, { recursive: true });
  }
}

// 例。file に text を置くと、errors のとおりに報告される。見落としが見つかったら、テストを足さずに、ここに例を足す。
const cases: { file: string; text: string; errors: string[] }[] = [
  { file: "facets/bad.sh", text: "# コード\n", errors: ["facets/bad.sh: error[content-is-not-code]"] },
  { file: "core/bad.sh", text: "# TypeScript 以外\n", errors: ["core/bad.sh: error[code-is-typescript]"] },
  { file: "core/names.ts", text: "const dir = process.env.ARTIFACTS_DIR;\n", errors: ["core/names.ts:1: error[core-no-runtime-names]"] },
  { file: "core/upward.ts", text: 'import { run } from "../.archon/workflows/x/scripts/run";\n', errors: ["core/upward.ts:1: error[core-no-upward-import]"] },
  { file: "launch/upward.ts", text: 'import { assemble } from "../core";\n', errors: ["launch/upward.ts:1: error[launch-stands-alone]"] },
  { file: ".archon/workflows/x/scripts/config.ts", text: "export const env = { CLAUDE_CONFIG_DIR };\n", errors: [".archon/workflows/x/scripts/config.ts:1: error[config-dir-only-in-launch]"] },
  { file: "facets/holes.md", text: "差分は {{diff}} を見ること。\n", errors: ["facets/holes.md:1: error[facet-no-holes]"] },
  { file: ".archon/workflows/x/prompt.md", text: "範囲は $scope.output.summary のとおり。\n", errors: [".archon/workflows/x/prompt.md:1: error[prompt-no-node-names]"] },
  {
    // review は引用符つきのキー、again は繰り返しで、どちらも失敗する。ok は引用符つきの値で、通る（誤って失敗させたことがある）。
    file: ".archon/workflows/x/x.yaml",
    text: `nodes:
  - id: review
    "prompt": 読んで指摘すること
  - { id: ok, command: x, context: "fresh" }
  - id: again
    loop: { prompt: 直すこと, until_bash: "true", max_iterations: 3 }
`,
    errors: [".archon/workflows/x/x.yaml（ステップ review）: error[ai-node-needs-fresh]", ".archon/workflows/x/x.yaml（ステップ again）: error[ai-node-needs-fresh]"],
  },
  // 読めない YAML は、調べないまま通さない。
  { file: ".archon/workflows/x/broken.yaml", text: "nodes: review\n", errors: [".archon/workflows/x/broken.yaml: error[cannot-check]"] },
];
const expected = cases.flatMap((example) => example.errors);

test("例を調べた結果の全部が、期待と一致する", () => {
  const actual = checkTree(Object.fromEntries(cases.map((example) => [example.file, example.text])));
  expect(actual.sort()).toEqual([...expected].sort());
});

const sized = rules.filter((rule) => "maxLines" in rule);

for (const id of new Set(rules.filter((rule) => !("maxLines" in rule)).map((rule) => rule.id))) {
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
