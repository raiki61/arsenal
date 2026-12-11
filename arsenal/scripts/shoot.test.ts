// 撮る所は見ない。ブラウザが要り、CI の OS ごとに有無が違うため。PATH を空にして、どの機械でもブラウザが無い形で動かす。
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
  const env = { PATH: "", INPUTS_PAGE: join(dir, "page.html"), INPUTS_SCENES: join(dir, "scenes.json"), INPUTS_INTO: "given", ARTIFACTS_DIR: dir };
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "shoot.ts")], { env });
  return { code: child.exitCode, stderr: child.stderr.toString() };
}

test("場面が無いとき、名前・幅・高さが欠けたか誤った場面、同じ名前の場面があるときは、ブラウザを探す前に失敗させる", () => {
  expect(run([]).stderr).toContain("holds no scene");
  expect(run([{ name: "Top", width: 800, height: 600 }]).stderr).toContain("bad scene");
  expect(run([{ width: 800, height: 600 }]).stderr).toContain("bad scene");
  expect(run([{ name: "top", width: 800 }]).stderr).toContain("bad scene");
  expect(run([{ name: "top", width: 0, height: 600 }]).stderr).toContain("bad scene");
  expect(run([{ name: "top", width: 800.5, height: 600 }]).stderr).toContain("bad scene");
  expect(
    run([
      { name: "top", width: 800, height: 600 },
      { name: "top", width: 640, height: 600 },
    ]).stderr,
  ).toContain("unique name");
});

test("場面が正しく、ブラウザが無いときは、探した名前を出して失敗させる", () => {
  expect(run([{ name: "top", width: 800, height: 600 }]).stderr).toContain("no Chrome-family browser");
});
