// 文を読むスクリプト（read-texts.ts）のテスト。テストはスクリプトの隣に置く（方式設計書の「置き場と依存の向き」）。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "read-texts-"));
  Bun.spawnSync(["git", "init", "-q", dir]);
  mkdirSync(join(dir, "parts"));
  writeFileSync(join(dir, "parts/a.md"), "# a\n\nbody a\n\n<!-- for people -->\n");
  writeFileSync(join(dir, "parts/b.md"), "# b\n");
  writeFileSync(join(dir, "parts/note.md"), "<!-- only a note -->\n");
});
afterEach(() => rmSync(dir, { recursive: true }));

// 根の下のフォルダから打って、パスが根から読まれることも確かめる。
function run(paths: string) {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "read-texts.ts")], { cwd: join(dir, "parts"), env: { PATH: process.env.PATH ?? "", INPUTS_PATHS: paths } });
  return { code: child.exitCode, out: child.exitCode === 0 ? JSON.parse(child.stdout.toString()) : null, stderr: child.stderr.toString() };
}

test("指定の順に、根からのパスと、コメントを除いた文を返す", () => {
  expect(run("parts/b.md  parts/a.md").out).toEqual({
    texts: [
      { path: "parts/b.md", text: "# b\n" },
      { path: "parts/a.md", text: "# a\n\nbody a\n" },
    ],
  });
});

test("パスが無ければ、失敗する", () => {
  for (const paths of ["", "  "]) expect(run(paths).stderr).toContain("read-texts: no path was given.");
});

test("読めるファイルでない物か、コメントを除くと空の物が 1 つでもあれば、残りで進まずに失敗する", () => {
  expect(run("parts/a.md parts/missing.md").stderr).toContain("read-texts: parts/missing.md is not a file");
  expect(run("parts/a.md parts").stderr).toContain("read-texts: parts is not a file");
  expect(run("parts/a.md parts/note.md").stderr).toContain("read-texts: parts/note.md has no text");
});
