// ラッパーを確かめる。Archon の代わりに、宣言した入力（pr）を返す小さなコマンドを ARCHON_CLI_COMMAND に置く。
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

async function wrapper(inputs: Record<string, string>) {
  const archon = [process.execPath, "-e", 'console.log(JSON.stringify({ metadata: { inputs: { pr: "12" } } }))'];
  const env = { PATH: process.env.PATH ?? "", ARCHON_CLI_COMMAND: JSON.stringify(archon), WORKFLOW_ID: "run-1", ARTIFACTS_DIR: work, INPUTS_PR: "12", ...inputs };
  const child = Bun.spawn([process.execPath, join(import.meta.dir, "assemble.ts")], { env, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { stdout, stderr, code };
}

test("宣言した値は run に文字列のまま入り、残りの値はステップの結果として JSON で読まれる。プロンプトが記録される", async () => {
  const diff_path = join(work, "change.diff");
  writeFileSync(diff_path, "+a\n");
  const change = { base: "main", fork: "0000000", diff_path };
  const r = await wrapper({ INPUTS_STEP: "review", INPUTS_CHANGE: JSON.stringify(change) });
  expect(r.code).toBe(0);
  const prompt: string = JSON.parse(r.stdout).prompt;
  const input = prompt.slice(prompt.indexOf("# 入力\n```json\n") + "# 入力\n```json\n".length, prompt.lastIndexOf("```"));
  expect(JSON.parse(input)).toEqual({ run: { pr: "12" }, change });
  expect(existsSync(join(work, "review/prompt.md"))).toBeTrue();
});

test("11 章の 10: エラーの時に、終了コードが 1 で、標準出力が空で、標準エラーが 1 行の決まった形である", async () => {
  const r = await wrapper({ INPUTS_STEP: "no-such-step" });
  expect(r.code).toBe(1);
  expect(r.stdout).toBe("");
  expect(r.stderr).toBe("assemble: step-not-found: steps/no-such-step.json\n");
});
