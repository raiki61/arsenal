import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const lens = (...severities: string[]) => ({ status: "done", reason: "", scope: "s", findings: severities.map((severity) => ({ severity, scene: "top", where: "w", problem: "p", change: "c" })) });
const member = (lens: string, index: number) => ({ lens, index });
const shot = (...errors: (string | undefined)[]) => ({ images: errors.map((error, i) => ({ scene: `s${i}`, path: "p", ...(error === undefined ? {} : { error }) })) });
// 撮った画像の一覧は、止まった画面と動かした場面の 2 つを、撮るスクリプトと同じく、ファイルのパスで渡す。
function run(lenses: unknown, groups: unknown, [still, ux]: [unknown, unknown] = [shot(undefined), shot()]) {
  const dir = mkdtempSync(join(tmpdir(), "pick-fixes-"));
  writeFileSync(join(dir, "shots.json"), JSON.stringify(still));
  writeFileSync(join(dir, "ux-shots.json"), JSON.stringify(ux));
  writeFileSync(join(dir, "lenses.json"), JSON.stringify(lenses));
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "pick-fixes.ts")], {
    env: {
      PATH: process.env.PATH ?? "",
      INPUTS_LENSES: join(dir, "lenses.json"),
      INPUTS_GROUPS: JSON.stringify({ groups }),
      INPUTS_SHOTS: join(dir, "shots.json"),
      INPUTS_UX_SHOTS: join(dir, "ux-shots.json"),
    },
  });
  return { code: child.exitCode, out: child.exitCode === 0 ? JSON.parse(child.stdout.toString()) : undefined, stdout: child.stdout.toString(), stderr: child.stderr.toString() };
}

test("まとまりの重さは一番重い指摘に合わせ、high を直し、1 つの目だけの medium は直さない。high があれば終わらない", () => {
  const r = run({ a: lens("medium", "nit"), b: lens("high", "medium") }, [
    { key: "same", problem: "p", members: [member("b", 0), member("a", 0)] }, // 一番重い指摘を先に置き、最後の指摘の重さを取る実装を落とす
    { key: "nit", problem: "p", members: [member("a", 1)] },
    { key: "lone", problem: "p", members: [member("b", 1)] },
  ]);
  expect(r.code).toBe(0);
  expect(r.out.done).toBe(false);
  expect(r.out.fix.map((g: { key: string; severity: string }) => [g.key, g.severity])).toEqual([["same", "high"]]);
  expect(r.out.rest.map((g: { key: string }) => g.key)).toEqual(["lone", "nit"]); // 1 つの目だけの medium は直さない。重い順に並ぶ
});

test("同じ目が 2 回言っても、目の数は 1 と数え、medium は直さない。blocker と high が無ければ終わる", () => {
  const r = run({ a: lens("medium", "medium") }, [{ key: "k", problem: "p", members: [member("a", 0), member("a", 1)] }]);
  expect(r.out).toMatchObject({ done: true, fix: [], rest: [{ key: "k", severity: "medium", lenses: ["a"] }], not_seen: [] });
});

test("見終えていない目があれば、指摘が無くても終わらない", () => {
  const r = run({ a: lens(), b: { status: "not-seen", reason: "r", scope: "s", findings: [] } }, []);
  expect(r.out).toMatchObject({ done: false, not_seen: [{ lens: "b", reason: "r" }] });
});

test("JavaScript が誤った場面があれば、指摘が無くても終わらない", () => {
  const r = run({ a: lens() }, [], [shot(undefined), shot(undefined, "Error: no button")]);
  expect(r.out).toMatchObject({ done: false, not_seen: [{ scene: "s1", reason: "Error: no button" }] });
  const still = run({ a: lens() }, [], [shot("Error: no top"), shot()]);
  expect(still.out).toMatchObject({ done: false, not_seen: [{ scene: "s0", reason: "Error: no top" }] });
});

test("同じ重さのまとまりは、言った目の多い順に並ぶ", () => {
  const r = run({ a: lens("high", "high"), b: lens("high") }, [
    { key: "one", problem: "p", members: [member("a", 0)] },
    { key: "two", problem: "p", members: [member("a", 1), member("b", 0)] },
  ]);
  expect(r.out.fix.map((g: { key: string }) => g.key)).toEqual(["two", "one"]);
});

test("束ねから落ちた指摘、2 つに入った指摘、無い指摘を指す束ねは、判定を出さずに失敗させる", () => {
  const failed = (lenses: unknown, groups: unknown) => {
    const r = run(lenses, groups);
    expect(r.code).not.toBe(0);
    expect(r.stdout).toBe("");
    return r.stderr;
  };
  expect(failed({ a: lens("nit") }, [])).toContain("a #0 is in no group");
  expect(
    failed({ a: lens("nit") }, [
      { key: "x", problem: "p", members: [member("a", 0)] },
      { key: "y", problem: "p", members: [member("a", 0)] },
    ]),
  ).toContain("in more than one group");
  expect(failed({ a: lens() }, [{ key: "x", problem: "p", members: [member("a", 0)] }])).toContain("does not exist");
});

test("2 つの目が言った medium のまとまりは直す物に入り、nit は入らない。blocker だけでも終わらない（決まりを消すと落ちる）", () => {
  const medium = run({ a: lens("medium", "nit"), b: lens("medium", "nit") }, [
    { key: "m", problem: "p", members: [member("a", 0), member("b", 0)] },
    { key: "n", problem: "p", members: [member("a", 1), member("b", 1)] },
  ]);
  expect(medium.out).toMatchObject({ done: true, fix: [{ key: "m", severity: "medium" }], rest: [{ key: "n", severity: "nit" }] });
  const blocker = run({ a: lens("blocker") }, [{ key: "b", problem: "p", members: [member("a", 0)] }]);
  expect(blocker.out).toMatchObject({ done: false, fix: [{ key: "b", severity: "blocker" }] });
});
