// 画面を撮るスクリプト（shoot.ts）のテスト。ブラウザの要らない所（場面の確かめ）だけを見る。撮る所はブラウザが要り、CI の OS ごとに有無が違うので、ここでは見ない。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "shoot-"));
});
afterEach(() => rmSync(dir, { recursive: true }));
function run(scenes: unknown) {
  writeFileSync(join(dir, "scenes.json"), JSON.stringify({ scenes }));
  const env = { PATH: process.env.PATH ?? "", INPUTS_PAGE: join(dir, "page.html"), INPUTS_SCENES: join(dir, "scenes.json"), INPUTS_INTO: "given", ARTIFACTS_DIR: dir };
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "shoot.ts")], { env });
  return { code: child.exitCode, stderr: child.stderr.toString() };
}

test("場面が無いとき、名前・幅・高さの欠けた場面があるときは、ブラウザを起動する前に失敗させる", () => {
  expect(run([]).stderr).toContain("holds no scene");
  expect(run([{ name: "Top", width: 800, height: 600 }]).stderr).toContain("bad scene");
  expect(run([{ name: "top", width: 800 }]).stderr).toContain("bad scene");
});
