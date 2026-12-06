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
const cases: { file: string; text: string; errors: string[] }[] = [
  { file: "facets/bad.sh", text: "# コード\n", errors: ["facets/bad.sh: error[content-is-not-code]"] },
  { file: "core/bad.sh", text: "# TypeScript 以外\n", errors: ["core/bad.sh: error[code-is-typescript]"] },
  { file: "core/names.ts", text: "const dir = process.env.ARTIFACTS_DIR;\n", errors: ["core/names.ts:1: error[core-no-runtime-names]"] },
  // 通る例（誤って失敗させたことがある）: Archon と関係のない名前と、区画の名前と同じ語
  { file: "core/ok.ts", text: 'export const MAX_INPUTS = 3;\nexport const kinds = ["lint", "launch"];\n', errors: [] },
  { file: "core/upward.ts", text: 'import { run } from "../.archon/workflows/x/scripts/run";\n', errors: ["core/upward.ts:1: error[core-no-upward-import]"] },
  { file: ".archon/workflows/x/scripts/config.ts", text: "export const env = { CLAUDE_CONFIG_DIR };\n", errors: [".archon/workflows/x/scripts/config.ts:1: error[config-dir-only-in-launch]"] },
  { file: "launch/arsenal.test.ts", text: "export {};\n", errors: [] },
  { file: "launch/archon-config.yaml", text: "assistant: claude\n", errors: [] },
  { file: "launch/other.yaml", text: "a: 1\n", errors: ["launch/other.yaml: error[code-is-typescript]"] },
  { file: "launch/x.py", text: "# python\n", errors: ["launch/x.py: error[code-is-typescript]"] },
  { file: "facets/holes.md", text: "差分は {{diff}} を見ること。\n", errors: ["facets/holes.md:1: error[facet-no-holes]"] },
  { file: ".archon/workflows/x/prompt.md", text: "範囲は $scope.output.summary のとおり。\n", errors: [".archon/workflows/x/prompt.md:1: error[prompt-no-node-names]"] },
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
