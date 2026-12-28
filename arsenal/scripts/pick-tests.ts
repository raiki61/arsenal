// AI が挙げたテストの一覧（INPUTS_LISTED。JSON の字）を、変更（INPUTS_DIFF_PATH の差分）と作業ツリーに当てて確かめ、点検するテストに番号を付けて、ファイルに書く。
// 返す物: 点検するテストのファイル tests_path と、点検しない物を訳と一緒に並べたファイル left_path。
// 何がテストかは、言語とテストの道具ごとに書き方が違い、字では決まらないので、AI に挙げさせる。AI が落とした物を黙って通さないように、変更が触ったファイルの全部に答えたかと、写した行が在るかを、ここで見る。
// 見えない物: テストのあるファイルの中で、AI が挙げ忘れた 1 件。ファイルに答えがあるので、残りにも出ない。
// 上限の 40 は、1 回の点検で全件に答えが付くと確かめた数である。上限を上げるときは、全件に答えが付くかを確かめ直す。
import { readFileSync, realpathSync, statSync } from "node:fs";
import { join } from "node:path";
import { changedPaths } from "./change-diff";
import { check } from "./check-places";
import { writeRunText } from "./run-file";
import { repoRoot } from "./tree-hash";

type Listed = { path: string; tests: { name: string; line: string; near: boolean }[] };
export type Test = { id: string; path: string; name: string; line: string; lines: number[]; by: "added" | "edited" };
export type Left = { path: string; name: string; line: string; why: string };
export const LIMIT = 40;
function fail(why: string): never {
  throw new Error(`pick-tests: ${why}`);
}
type Found = Omit<Test, "id"> & { near: boolean };
const rank = ({ near, by }: Found) => (near ? 0 : 2) + (by === "added" ? 0 : 1);
export function pick(files: Listed[], root: string, diff: string): { tests: Test[]; left: Left[] } {
  const touched = [...changedPaths(diff)].filter((path) => statSync(join(root, path), { throwIfNoEntry: false })?.isFile());
  const look = (path: string, { name, line, near }: Listed["tests"][number]): Found | Left => {
    if (!touched.includes(path)) return { path, name, line, why: "not a file the change touches" };
    const [place] = check([{ places: [{ file: path, quote: line }] }], root, diff).flatMap((c) => c.places);
    if (place?.state !== "matched") return { path, name, line, why: place?.why ?? "" };
    return { path, name, line, lines: place.lines, by: place.by_change.length > 0 ? "added" : "edited", near };
  };
  const seen = new Map(files.flatMap(({ path, tests }) => tests.map((test) => [JSON.stringify([path, test.name, test.line]), look(path, test)] as const)));
  const found = [...seen.values()].filter((x) => "lines" in x).sort((a, b) => rank(a) - rank(b));
  const left = [
    ...[...seen.values()].filter((x) => "why" in x),
    ...touched.filter((path) => !files.some((file) => file.path === path)).map((path) => ({ path, name: "", line: "", why: "the listing does not say whether this file holds tests" })),
  ];
  if (found.length === 0) fail(`the change adds or edits no test to look at.${left.map(({ path, name, why }) => ` ${path} ${name}: ${why}.`).join("")}`);
  const over = found.slice(LIMIT).map(({ path, name, line }) => ({ path, name, line, why: `over the limit of ${LIMIT} tests` }));
  return { tests: found.slice(0, LIMIT).map(({ near: _, ...test }, i) => ({ id: `t${i + 1}`, ...test })), left: [...left, ...over] };
}

if (import.meta.main) {
  const { files }: { files: Listed[] } = JSON.parse(process.env.INPUTS_LISTED || fail("INPUTS_LISTED is not set."));
  const diff = readFileSync(process.env.INPUTS_DIFF_PATH || fail("INPUTS_DIFF_PATH is not set."), "utf8");
  const { tests, left } = pick(files, realpathSync(repoRoot()), diff);
  // 字下げを付けて書くのは、AI が Read で読むので、長い 1 行にしないため。
  const write = (name: string, value: unknown) => writeRunText("pick-tests", name, JSON.stringify(value, null, 2));
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify({ tests_path: write("tests.json", tests), left_path: write("left.json", left) }));
}
