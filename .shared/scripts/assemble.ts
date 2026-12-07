// ラッパー: Archon から届いた値を読み、組み立ての本体に渡す（docs/specs/prompt-assembly.md の 1 章、4.2、10 章）。判断と整形は本体が行う。
// 値は、ARCHON_RUN_ENV_KEYS（Archon がスクリプトに渡す、実行の契約のキーの一覧。Archon の文書にある）にある INPUTS_* だけから読む。
// 宣言した入力と with: の値が入り、呼び出し元の環境にある INPUTS_* は入らない（検証 13）。
// 名前は、Archon が大文字にしハイフンを下線にした形から、頭の INPUTS_ を外して小文字に戻すだけにする。ステップの結果と共通の値は、本体が分ける。
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AssembleError, assemble } from "../../core/assemble/assemble";

try {
  const keys: string[] = JSON.parse(process.env.ARCHON_RUN_ENV_KEYS ?? "[]");
  const table = Object.fromEntries(keys.filter((key) => key.startsWith("INPUTS_")).map((key) => [key.slice(7).toLowerCase(), process.env[key] ?? ""]));
  // step は、with: に書いたステップ名である（仕様 6 章）。値ではないので、表から分ける。
  const { step = "", ...values } = table;
  const workDir = process.env.ARTIFACTS_DIR ?? "";
  const prompt = assemble({ step, values, workDir, notes: ["engine-archon", "model-claude"] });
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
