// 在った場所を照合するスクリプト（check-places.ts）のテスト。
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check } from "./check-places";

// 作り物の題材: 予約の期限（holdDays）を、貸し出しと延長の 2 か所が読む。
const top = realpathSync(mkdtempSync(join(tmpdir(), "check-places-")));
const root = join(top, "repo");
mkdirSync(join(root, "src"), { recursive: true });
writeFileSync(join(root, "src/hold.ts"), "export const holdDays = 7;\nlend(holdDays);\n\n  renew( holdDays );\r\nlend(holdDays);\n");
writeFileSync(join(top, "secret.txt"), "holdDays\n");
symlinkSync(join(top, "secret.txt"), join(root, "link.txt"));
symlinkSync("src/hold.ts", join(root, "inner.ts"));
const DIFF = [
  "This file is the change, as a unified diff.",
  "",
  "diff --git a/src/hold.ts b/src/hold.ts",
  "--- a/src/hold.ts",
  "+++ b/src/hold.ts",
  "@@ -1,2 +1,2 @@",
  " export const holdDays = 7;",
  "-lend(14);",
  "+lend(holdDays);",
  "@@ -4 +4,2 @@ export const",
  "   renew( holdDays );",
  "+lend(holdDays);",
  "",
].join("\n");
const axis = (...places: { file: string; quote: string }[]) => ({ axis: "a", verdict: "omittable", why: "w", differs: ["d1"], places, searched: ["src/"] });
const one = (file: string, quote: string) => check([axis({ file, quote })], root, DIFF)[0]?.places[0];

test("写しが在る行の番号を全部付け、変更が足した行を分けて示す", () => {
  expect(one("src/hold.ts", "holdDays = 7")).toEqual({ file: "src/hold.ts", quote: "holdDays = 7", state: "matched", lines: [1], by_change: [], why: "" });
  expect(one("src/hold.ts", "lend(holdDays);")).toMatchObject({ state: "matched", lines: [2, 5], by_change: [2, 5] });
});

test("空白の数の違いは、違いに数えない。リポジトリの中を指すリンクと絶対パスは、指す先で照合する", () => {
  expect(one("src/hold.ts", "\trenew( holdDays );")).toMatchObject({ lines: [4], by_change: [] });
  expect(one("inner.ts", "lend(holdDays);")).toMatchObject({ state: "matched", lines: [2, 5], by_change: [2, 5] });
  expect(one(join(root, "src/hold.ts"), "holdDays = 7")).toMatchObject({ state: "matched", lines: [1] });
});

test("照合できない場所は、訳を付け、AI の答えを変えずに返す", () => {
  const whys: [string, string, string][] = [
    ["src/hold.ts", "holdDays = 8", "the quote is on no line of the file"],
    ["src/hold.ts", "  ", "the quote is empty"],
    ["src/none.ts", "holdDays", "the file cannot be read (ENOENT)"],
    ["src", "holdDays", "not a file"],
    ["../secret.txt", "holdDays", "points outside the repository"],
    [join(top, "secret.txt"), "holdDays", "points outside the repository"],
    ["link.txt", "holdDays", "points outside the repository"],
  ];
  for (const [file, quote, why] of whys) expect(one(file, quote)).toEqual({ file, quote, state: "unmatched", lines: [], by_change: [], why });
  const given = axis({ file: "src/none.ts", quote: "holdDays" }, { file: "src/hold.ts", quote: "holdDays = 7" });
  const [out] = check([given], root, DIFF);
  expect({ ...out, places: out?.places.map(({ file, quote }) => ({ file, quote })) }).toEqual(given);
  expect(out?.places.map((p) => p.state)).toEqual(["unmatched", "matched"]);
});

test("下のフォルダで動いても、根からのパスで読む。照合した場所と探した範囲は、軸を並べるスクリプトの返す軸まで届く", () => {
  Bun.spawnSync(["git", "init", "-q", root]);
  writeFileSync(join(top, "change.diff"), DIFF);
  const env = {
    PATH: process.env.PATH ?? "",
    ARTIFACTS_DIR: join(top, "artifacts"),
    INPUTS_AXES: JSON.stringify({ axes: [axis({ file: "src/hold.ts", quote: "holdDays = 7" })] }),
    INPUTS_DIFF_PATH: join(top, "change.diff"),
  };
  const run = (e: Record<string, string>, script = "check-places.ts") => Bun.spawnSync([process.execPath, join(import.meta.dir, script)], { env: e, cwd: join(root, "src") });
  const { path } = JSON.parse(run(env).stdout.toString());
  writeFileSync(join(top, "tally.json"), JSON.stringify({ differs: [{ id: "d1" }] }));
  const fold = run({ PATH: env.PATH, INPUTS_AXES: path, INPUTS_TALLIED: join(top, "tally.json"), INPUTS_STANCE: "s", INPUTS_CAUSES: "[]" }, "fold-axes.ts");
  const [folded] = JSON.parse(fold.stdout.toString()).omittable;
  expect(folded.places).toEqual([{ file: "src/hold.ts", quote: "holdDays = 7", state: "matched", lines: [1], by_change: [], why: "" }]);
  expect(folded.searched).toEqual(["src/"]);
  const { INPUTS_DIFF_PATH: _, ...without } = env;
  expect(run(without).stderr.toString()).toContain("check-places: INPUTS_DIFF_PATH is not set.");
});
