// 指摘に番号を付けるスクリプト（number-findings.ts）のテスト。テストはスクリプトの隣に置く（方式設計書の「置き場と依存の向き」）。
import { expect, test } from "bun:test";
import { join } from "node:path";

const run = (lenses: string) => Bun.spawnSync([process.execPath, join(import.meta.dir, "number-findings.ts")], { env: { PATH: process.env.PATH ?? "", INPUTS_LENSES: lenses } });

test("目ごとの指摘に、目の名前と、その目の中の番号を付けて並べる。目が無ければ失敗する", () => {
  const ok = run(JSON.stringify({ a: { findings: [{ p: 1 }, { p: 2 }] }, b: { findings: [{ p: 3 }] } }));
  expect(JSON.parse(ok.stdout.toString()).findings).toEqual([
    { lens: "a", index: 0, p: 1 },
    { lens: "a", index: 1, p: 2 },
    { lens: "b", index: 0, p: 3 },
  ]);
  expect(run("{}").exitCode).not.toBe(0);
});
