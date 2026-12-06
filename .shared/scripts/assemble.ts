// ラッパー: Archon から届いた値を読み、組み立ての本体に渡す（docs/specs/prompt-assembly.md の 1 章、10 章）。判断と整形は本体が行う。
// Archon は、with: の値と宣言した入力を、どちらも環境変数 INPUTS_<名前を大文字にした物> で渡す。
// 共通の値は、宣言した物である。宣言は、実行のメタデータ（workflow get の metadata.inputs）から読む（検証 13）。
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AssembleError, assemble } from "../../core/assemble/assemble";

try {
  const step = process.env.INPUTS_STEP ?? "";
  const cli: string[] = JSON.parse(process.env.ARCHON_CLI_COMMAND ?? "[]");
  const got = Bun.spawnSync([...cli, "workflow", "get", process.env.WORKFLOW_ID ?? "", "--json"]);
  if (got.exitCode !== 0) throw new Error(`workflow get failed: ${got.stderr.toString().trim()}`);
  const run: Record<string, string> = JSON.parse(got.stdout.toString()).metadata?.inputs ?? {};
  const shared = new Set(["STEP", ...Object.keys(run).map((name) => name.toUpperCase())]);
  const results = Object.fromEntries(
    Object.entries(process.env).flatMap(([key, value]) => (key.startsWith("INPUTS_") && !shared.has(key.slice(7)) ? [[key.slice(7).toLowerCase(), value ?? ""]] : [])),
  );
  const workDir = process.env.ARTIFACTS_DIR ?? "";
  const prompt = assemble({ step, run, results, workDir, notes: ["engine-archon", "model-claude"] });
  try {
    mkdirSync(join(workDir, step), { recursive: true });
    writeFileSync(join(workDir, step, "prompt.md"), prompt);
  } catch (error) {
    throw new AssembleError("record-failed", error instanceof Error ? error.message : String(error));
  }
  console.log(JSON.stringify({ prompt }));
} catch (error) {
  // process.exit() は呼ばない。bun が標準出力を流し切らずに終わるため（Archon の文書）。
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
