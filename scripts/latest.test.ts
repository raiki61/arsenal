// 新しい方の値を選ぶスクリプト（latest.ts）のテスト。テストはスクリプトの隣に置く（方式設計書の「置き場と依存の向き」）。
import { expect, test } from "bun:test";
import { join } from "node:path";

const run = (later: string, earlier: string) =>
  Bun.spawnSync([process.execPath, join(import.meta.dir, "latest.ts")], { env: { PATH: process.env.PATH ?? "", INPUTS_LATER: later, INPUTS_EARLIER: earlier } });

test("後の値があればそれを、無ければ前の値を返し、両方とも空なら失敗する", () => {
  expect(JSON.parse(run('{"n":2}', '{"n":1}').stdout.toString())).toEqual({ n: 2 });
  expect(JSON.parse(run("", '{"n":1}').stdout.toString())).toEqual({ n: 1 });
  expect(run("", "").exitCode).not.toBe(0);
});
