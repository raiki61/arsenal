// ラッパーを、docs/specs/prompt-assembly.md の 11 章の 10 で確かめる。エラーの時に、終了コードが 1 で、標準出力が空で、標準エラーが 5.3 の形である。
// Archon の代わりに、宣言した入力を返す小さなコマンドを ARCHON_CLI_COMMAND に置く。
import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("10: エラーの時に、終了コードが 1 で、標準出力が空で、標準エラーが 1 行の決まった形である", async () => {
  const work = mkdtempSync(join(tmpdir(), "wrapper-"));
  try {
    const archon = [process.execPath, "-e", 'console.log(JSON.stringify({ metadata: { inputs: { pr: "12" } } }))'];
    const env = { PATH: process.env.PATH ?? "", ARCHON_CLI_COMMAND: JSON.stringify(archon), WORKFLOW_ID: "run-1", ARTIFACTS_DIR: work, INPUTS_STEP: "no-such-step", INPUTS_PR: "12" };
    const child = Bun.spawn([process.execPath, join(import.meta.dir, "assemble.ts")], { env, stdout: "pipe", stderr: "pipe" });
    const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    expect(code).toBe(1);
    expect(stdout).toBe("");
    expect(stderr).toBe("assemble: step-not-found: steps/no-such-step.json\n");
  } finally {
    rmSync(work, { recursive: true });
  }
});
