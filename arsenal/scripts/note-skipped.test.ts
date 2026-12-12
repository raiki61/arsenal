// 目の出力を、動かなかった目にも値のある形で返すスクリプト（note-skipped.ts）のテスト。テストはスクリプトの隣に置く（方式設計書の「置き場と依存の向き」）。
import { expect, test } from "bun:test";
import { join } from "node:path";

function run(output: string, why: string) {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "note-skipped.ts")], { env: { PATH: process.env.PATH ?? "", INPUTS_OUTPUT: output, INPUTS_WHY: why } });
  return { code: child.exitCode, text: child.exitCode === 0 ? (JSON.parse(child.stdout.toString()) as { text: string }).text : "", stderr: child.stderr.toString() };
}

test("動いた目の出力は、そのまま 1 行の JSON の字で返す", () => {
  const lens = { status: "done", reason: "", scope: "s", findings: [{ path: "a.ts", problem: "p", reason: "r" }] };
  const r = run(JSON.stringify(lens), "unused");
  expect(r.text).not.toContain("\n");
  expect(JSON.parse(r.text)).toEqual(lens);
});

test("動かなかった目は、動かなかったことと訳を書いた値を返す", () => {
  const value = JSON.parse(run("null", "The change makes no such decision.").text);
  expect(value.status).toBe("not-run");
  expect(value.reason).toContain("did not run");
  expect(value.reason).toContain("The change makes no such decision.");
  expect(value.scope).toBe("nothing");
  expect(value.findings).toEqual([]);
});

test("目の出力が JSON でないか、動かなかった訳が無ければ、失敗する", () => {
  const notJson = run("", "why");
  expect(notJson.code).not.toBe(0);
  expect(notJson.stderr).toContain("note-skipped: INPUTS_OUTPUT is not JSON");
  const noWhy = run("null", " ");
  expect(noWhy.code).not.toBe(0);
  expect(noWhy.stderr).toContain("note-skipped: the lens did not run and INPUTS_WHY is empty.");
});
