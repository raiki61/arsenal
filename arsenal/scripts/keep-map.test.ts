// 分野の地図の 1 回分を控えに足すスクリプト（keep-map.ts）のテスト。
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { keep } from "./keep-map";

const kept = (field: string) => ({ field, map: `/${field}/map.json`, diff: `/${field}/diff.json` });

test("前の回までの控えに足し、全部の分野ができたら止める", () => {
  expect(keep([], kept("a"), ["a", "b"])).toEqual({ maps: [kept("a")], done: false, round: 1 });
  expect(keep([kept("a")], kept("b"), ["a", "b"])).toEqual({ maps: [kept("a"), kept("b")], done: true, round: 2 });
});

test("地図と差のファイルを回ごとのフォルダに写すので、次の回が同じ名前のファイルを書き換えても、前の回の控えは変わらない", () => {
  const dir = mkdtempSync(join(tmpdir(), "keep-map-"));
  const [map, diff] = [join(dir, "map.json"), join(dir, "diff.json")];
  const round = (field: string, prev: string) => {
    writeFileSync(map, JSON.stringify({ field }));
    writeFileSync(diff, JSON.stringify({ unstated: [{ assumption: field }] }));
    const env = { PATH: process.env.PATH ?? "", ARTIFACTS_DIR: dir, INPUTS_FIELD: field, INPUTS_MAP: map, INPUTS_DIFF: diff, INPUTS_FIELDS: JSON.stringify(["a", "b"]), INPUTS_PREV: prev };
    const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "keep-map.ts")], { env });
    if (child.exitCode !== 0) throw new Error(child.stderr.toString());
    return child.stdout.toString();
  };
  const second = JSON.parse(round("b", round("a", "")));
  const { maps } = JSON.parse(readFileSync(second.path, "utf8"));
  expect(second.done).toBe(true);
  expect(maps.map((m: { map: string }) => JSON.parse(readFileSync(m.map, "utf8")).field)).toEqual(["a", "b"]);
  expect(maps.map((m: { diff: string }) => JSON.parse(readFileSync(m.diff, "utf8")).unstated[0]?.assumption)).toEqual(["a", "b"]);
});
