// 組み立ての本体を、docs/specs/prompt-assembly.md の 11 章の 1 から 9 で確かめる（10 はラッパーのテスト）。
// 本体は、自分の位置から arsenal の根を求める（10 章）。そこで、本体を一時のディレクトリの core/assemble/ に写し、
// その横に例の内容（facets/ など）を置いて、写した本体を読み込む。実物の facets/ は使わない。
import { afterAll, expect, test } from "bun:test";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import type * as Assemble from "./assemble";

const root = mkdtempSync(join(tmpdir(), "assemble-"));
const work = join(root, "work");
afterAll(() => rmSync(root, { recursive: true }));

const put = (file: string, text: string) => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
};
for (const file of readdirSync(import.meta.dir).filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))) {
  mkdirSync(join(root, "core/assemble"), { recursive: true });
  copyFileSync(join(import.meta.dir, file), join(root, "core/assemble", file));
}
put("facets/personas/reviewer.md", "\nYou review changes.\n\n");
put("facets/knowledge/tests.md", "Strong tests fail on wrong code.");
put("facets/policies/scope.md", "Only the change.");
put("facets/policies/money.md", "Costs `$HOME` and {{nothing}}.");
put("facets/instructions/review.md", "Read the diff first.");
put("facets/output-contracts/findings.md", "- `findings`: the list.");
put("criteria/errors/SKILL.md", "---\nname: errors\n---\n\nErrors are handled.\n");
put("runtime-notes/engine-x.md", "Answer in JSON only.");
put("runtime-notes/model-y.md", "\n");
put("work/scope/diff.patch", "+a\n");
put("work/empty.txt", "");
put("outside.txt", "x\n");
symlinkSync(join(root, "outside.txt"), join(work, "link.txt"));
const step = (name: string, def: object) => put(`steps/${name}.json`, JSON.stringify(def));
step("full", { persona: "reviewer", knowledge: ["tests"], criteria: ["errors"], policies: ["scope", "money"], instruction: "review", output_contract: "findings", inputs: ["scope"] });
step("bare", { persona: "reviewer", instruction: "review", output_contract: "findings" });
step("extra-key", { persona: "reviewer", instruction: "review", output_contract: "findings", writes_files: true });
step("no-persona", { instruction: "review", output_contract: "findings" });
step("no-facet", { persona: "nobody", instruction: "review", output_contract: "findings" });
step("no-criterion", { persona: "reviewer", criteria: ["nothing"], instruction: "review", output_contract: "findings" });

const { assemble } = (await import(join(root, "core/assemble/assemble.ts"))) as typeof Assemble;
const scope = (fields: object) => JSON.stringify({ count: 1, ...fields });
const request = (over: Partial<Assemble.Request> = {}): Assemble.Request => ({
  step: "full",
  values: { pr: "12", scope: scope({ diff_path: join(work, "scope/diff.patch") }) },
  workDir: work,
  notes: ["engine-x", "model-y"],
  ...over,
});
const fails = (over: Partial<Assemble.Request>, kind: string) => expect(() => assemble(request(over))).toThrow(new RegExp(`^assemble: ${kind}: `));

test("1, 2, 6, 7: 定義どおりの順と区切りで並び、値は入力にだけ現れ、本文は変わらずに入り、フロントマターは入らない", () => {
  const input = { run: { pr: "12" }, scope: { count: 1, diff_path: join(work, "scope/diff.patch") } };
  expect(assemble(request())).toBe(
    [
      "# ペルソナ\nYou review changes.",
      "# ナレッジ\nStrong tests fail on wrong code.\n\n---\n\nErrors are handled.",
      "# ポリシー\nOnly the change.\n\n---\n\nCosts `$HOME` and {{nothing}}.",
      "# インストラクション\nRead the diff first.",
      "# 出力契約\n- `findings`: the list.",
      "# 実行環境の注意\nAnswer in JSON only.",
      `# 入力\n\`\`\`json\n${JSON.stringify(input, null, 2)}\n\`\`\`\n`,
    ].join("\n\n"),
  );
});

test("1, 9: 中身が 0 個のセクションと、無いか空の実行環境の注意は、見出しごと出ない", () => {
  expect(assemble(request({ step: "bare", values: {}, notes: ["model-y", "engine-none"] }))).toBe(
    '# ペルソナ\nYou review changes.\n\n# インストラクション\nRead the diff first.\n\n# 出力契約\n- `findings`: the list.\n\n# 入力\n```json\n{\n  "run": {}\n}\n```\n',
  );
});

test("3: 存在しないステップ、定義にないキー、形の違う定義、存在しないファセットとレビュー観点は、それぞれの種類のエラーになる", () => {
  fails({ step: "nothing" }, "step-not-found");
  fails({ step: "../steps/full" }, "step-not-found");
  fails({ step: "extra-key", values: {} }, "unknown-key");
  fails({ step: "no-persona", values: {} }, "step-invalid");
  fails({ step: "no-facet", values: {} }, "facet-not-found");
  fails({ step: "no-criterion", values: {} }, "facet-not-found");
});

test("4: ステップ定義の inputs の値が無い、JSON として読めないと、エラーになる。inputs に無い名前は、共通の値として文字列のまま run に入る", () => {
  fails({ values: { pr: "12" } }, "input-missing");
  fails({ values: { scope: "not json" } }, "input-not-json");
  const input = (over: Partial<Assemble.Request>) => {
    const prompt = assemble(request(over));
    return JSON.parse(prompt.slice(prompt.indexOf("```json\n") + 8, prompt.lastIndexOf("```")));
  };
  expect(input({ step: "bare", values: { pr_number: "12", repo: "o/n" } })).toEqual({ run: { pr_number: "12", repo: "o/n" } });
});

test("5: 50,000 文字を超えると、エラーになる", () => {
  fails({ values: { ...request().values, pr: "字".repeat(50_000) } }, "too-long");
});

test("8: _path のフィールドが、無い、作業ディレクトリの外、空、相対パスのファイルを指すとエラーになる。入れ子の中も見る", () => {
  for (const path of [join(work, "none.txt"), join(work, "link.txt"), join(work, "empty.txt"), relative(process.cwd(), join(work, "scope/diff.patch"))]) {
    fails({ values: { scope: scope({ nested: [{ doc_path: path }] }) } }, "path-invalid");
  }
});
