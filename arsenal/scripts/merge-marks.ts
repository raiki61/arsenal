// シナリオごとの、たどった結果（stops と marks）を、作業ツリーと変更（INPUTS_DIFF_PATH の差分）に当て、同じ場所の印をまとめて番号を付け、どのシナリオも立ち止まらなかった変更の行を出す。
// 受け取る物: シナリオの名前の並び（INPUTS_NAMES。JSON の文字列）と、シナリオごとの結果（INPUTS_<名前>。JSON の文字列）。シナリオごとに分けて受け取るのは、環境変数 1 つの上限（検証 36）を、合計が超えるため。
// 続きの問いをするシナリオの結果は、1 回目と続きの答えの両方を、札で集めた配列（INPUTS_ASKED。Archon の文書 reference/workflow-language.md の「Binding every output of a type」）で受け取る。
// 印の行は、写した 1 行を含む行のうち、AI の言う行にいちばん近い行にする。AI の数えた行がずれても、同じ所の印を別の場所に分けないため。写しが見つからない印も落とさず、AI の言う行のまま located: false で残す。
// 立ち止まらなかった行は、AI に言わせずに、立ち止まった範囲を変更の足した行から引いて出す。1 つのシナリオが見落とした所を、そのシナリオの AI は言えないため。
import { readFileSync, realpathSync } from "node:fs";
import { addedLines, changedPaths } from "./change-diff";
import { locator } from "./check-places";
import { withoutDotSlash, writeRunReadable } from "./run-file";
import { repoRoot } from "./tree-hash";

export type Stop = { path: string; from: number; to: number; does: string };
export type Seen = { from: string; why: string; before: boolean };
export type Mark = { path: string; line: number; excerpt: string; question: string; snag: string; look: string[]; seen?: Seen };
export type Answer = { thing: string; path: string; line: number; cause: string; decides: string; gone: string; change: string };
export type Walk = { status: "done" | "not-applicable"; reason: string; stops: Stop[]; marks: Mark[] };
type Walked = Pick<Walk, "stops" | "marks">;
type Asked = { node: string; value: Walked & { answers: Answer[] } };
export type Placed = { id: string; path: string; line: number; excerpt: string; located: boolean; snags: { walk: string; question: string; snag: string; seen?: Seen }[]; look: string[] };
function fail(why: string): never {
  throw new Error(`merge-marks: ${why}`);
}
const ranges = (lines: number[], blank: (line: number) => boolean) => {
  const out: [number, number][] = [];
  for (const n of lines) {
    const last = out.at(-1);
    let next = last ? last[1] + 1 : n;
    while (next < n && blank(next)) next++;
    if (last && next === n) last[1] = n;
    else out.push([n, n]);
  }
  return out.map(([from, to]) => ({ from, to }));
};
// 再開した実行では、済んだ段の出力がもう一度記録されるので、段ごとに 1 件にする。
export function asked(records: Asked[]): { walks: [[string, Walked], [string, Walked]]; answers: Answer[] } {
  const once = [...new Map(records.map((record) => [record.node, record.value])).values()];
  const [first, more] = once;
  if (once.length !== 2 || !first || !more) fail(`the walk that is asked again gave ${once.length} outputs, not the walk and its answers.`);
  if (more.answers.length === 0) fail("the walk that is asked again answered about nothing the change adds.");
  return {
    walks: [
      ["change", first],
      ["asked", more],
    ],
    answers: more.answers,
  };
}
// 当てはまらないと言わずに 1 か所も立ち止まらなかったシナリオは、印が無いシナリオと見分けが付かないので、失敗させる。
function mustHaveStopped(stops: Stop[] | undefined, walk: string) {
  if (!stops?.length) fail(`${walk} stopped nowhere, so nothing was looked at on it.`);
}
export function merge(walks: [string, Walked][], root: string, diff: string) {
  const locate = locator(root, diff);
  const placed = new Map<string, Omit<Placed, "id">>();
  for (const [walk, { marks }] of walks) {
    for (const { path, line, excerpt, question, snag, look, seen } of marks) {
      const file = withoutDotSlash(path);
      const { lines } = locate({ file, quote: excerpt });
      const near = lines.length === 0 ? line : lines.reduce((a, b) => (Math.abs(b - line) < Math.abs(a - line) ? b : a));
      const key = JSON.stringify([file, near]);
      const place = placed.get(key) ?? { path: file, line: near, excerpt, located: false, snags: [], look: [] };
      place.located ||= lines.length > 0;
      place.snags.push({ walk, question, snag, ...(seen && { seen }) });
      place.look = [...new Set([...place.look, ...look])];
      placed.set(key, place);
    }
  }
  const marks: Placed[] = [...placed.values()].sort((a, b) => (a.path === b.path ? a.line - b.line : a.path < b.path ? -1 : 1)).map((place, i) => ({ id: `m${i + 1}`, ...place }));
  const stops = walks.flatMap(([, walk]) => walk.stops.map((stop) => ({ ...stop, path: withoutDotSlash(stop.path) })));
  const added = addedLines(diff);
  const unwalked = [...changedPaths(diff)].flatMap((path) => {
    const here = stops.filter((stop) => stop.path === path);
    const lines = [...(added.get(path) ?? [])];
    if (lines.length === 0) return here.length > 0 ? [] : [{ path, lines: [] }]; // 行を足していないファイル（消した、名前を替えたなど）は、立ち止まったかだけを見る
    const text = readFileSync(`${root}/${path}`, "utf8").split("\n");
    const blank = (n: number) => (text[n - 1] ?? "").trim() === "";
    const missed = lines.filter((n) => !blank(n) && !here.some(({ from, to }) => from <= n && n <= to));
    return missed.length > 0 ? [{ path, lines: ranges(missed, blank) }] : [];
  });
  return { marks, unwalked };
}

if (import.meta.main) {
  const names: string[] = JSON.parse(process.env.INPUTS_NAMES || fail("INPUTS_NAMES is not set."));
  const alone = names.map((name): [string, Walk] => {
    const walk = JSON.parse(process.env[`INPUTS_${name.toUpperCase()}`] || fail(`the output of the walk ${name} is not set.`));
    if (walk?.status !== "not-applicable") mustHaveStopped(walk?.stops, `the walk ${name}`);
    return [name, walk];
  });
  const again = asked(JSON.parse(process.env.INPUTS_ASKED || fail("INPUTS_ASKED is not set.")));
  mustHaveStopped(again.walks[0][1].stops, "the walk that is asked again");
  const answers = again.answers.map((answer, i) => ({ id: `a${i + 1}`, ...answer, path: withoutDotSlash(answer.path) }));
  const diff = readFileSync(process.env.INPUTS_DIFF_PATH || fail("INPUTS_DIFF_PATH is not set."), "utf8");
  const not_walked = alone.filter(([, { status }]) => status === "not-applicable").map(([walk, { reason }]) => ({ walk, why: reason }));
  const { marks, unwalked } = merge([...alone, ...again.walks], realpathSync(repoRoot()), diff);
  const write = (name: string, value: unknown) => writeRunReadable("merge-marks", name, value);
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify({ marks_path: write("marks.json", marks), answers_path: write("answers.json", answers), unwalked_path: write("unwalked.json", unwalked), not_walked }));
}
