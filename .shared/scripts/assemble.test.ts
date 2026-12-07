// ラッパーを確かめる。Archon の代わりに、ARCHON_RUN_ENV_KEYS（実行の契約のキーの一覧）と INPUTS_* を環境に置いて起動する。
// 組み立ての本体は、実物の steps/ と facets/ を読む。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let work: string;
beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), "wrapper-"));
});
afterEach(() => rmSync(work, { recursive: true }));

// inputs は、実行の契約として渡す INPUTS_* である。extra は、契約に無い環境変数（呼び出し元の物）である。
async function wrapper(inputs: Record<string, string>, extra: Record<string, string> = {}) {
  const env = { PATH: process.env.PATH ?? "", ARTIFACTS_DIR: work, ARCHON_RUN_ENV_KEYS: JSON.stringify(["ARTIFACTS_DIR", ...Object.keys(inputs)]), ...inputs, ...extra };
  const child = Bun.spawn([process.execPath, join(import.meta.dir, "assemble.ts")], { env, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { stdout, stderr, code };
}

test("契約にある値の名前は小文字に戻り、ステップの結果は JSON で、共通の値は文字列で入る。契約に無い INPUTS_* は入らない。プロンプトが記録される", async () => {
  const diff_path = join(work, "change.diff");
  writeFileSync(diff_path, "+a\n");
  const change = { base: "main", fork: "0000000", diff_path };
  const r = await wrapper({ INPUTS_STEP: "review", INPUTS_CHANGE: JSON.stringify(change), INPUTS_PR_NUMBER: "12" }, { INPUTS_LEAK: "leaked" });
  expect(r.code).toBe(0);
  const prompt: string = JSON.parse(r.stdout).prompt;
  const input = prompt.slice(prompt.indexOf("# 入力\n```json\n") + "# 入力\n```json\n".length, prompt.lastIndexOf("```"));
  expect(JSON.parse(input)).toEqual({ run: { pr_number: "12" }, change });
  expect(existsSync(join(work, "review/prompt.md"))).toBeTrue();
});

test("11 章の 10: エラーの時に、終了コードが 1 で、標準出力が空で、標準エラーが 1 行の決まった形である", async () => {
  const r = await wrapper({ INPUTS_STEP: "no-such-step" });
  expect(r.code).toBe(1);
  expect(r.stdout).toBe("");
  expect(r.stderr).toBe("assemble: step-not-found: steps/no-such-step.json\n");
});
