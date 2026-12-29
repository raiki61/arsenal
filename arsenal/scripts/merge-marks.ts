// シナリオごとの、たどった結果（stops と marks）を、作業ツリーと変更（INPUTS_DIFF_PATH の差分）に当て、同じ場所の印をまとめて番号を付け、どのシナリオも立ち止まらなかった変更の行を出す。
// INPUTS_ASKED の形は、Archon が決める（文書 reference/workflow-language.md の「Binding every output of a type」）。
// 印の行は、写した 1 行を含む行のうち、AI の言う行にいちばん近い行にする。AI の数えた行がずれても、同じ所の印を別の場所に分けないため。写しが見つからない印も落とさず、AI の言う行のまま located: false で残す。
// 立ち止まらなかった行は、AI に言わせずに、立ち止まった範囲を変更の足した行から引いて出す。1 つのシナリオが見落とした所を、そのシナリオの AI は言えないため。
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { addedLines, changedPaths } from "./change-diff";
import { locator } from "./check-places";
import { namedInputs } from "./named-inputs";
import { readRunFile, withoutDotSlash, writeRunReadable } from "./run-file";
import { repoRoot } from "./tree-hash";

type Stop = { path: string; from: number; to: number; does: string };
type Seen = { from: string; why: string; before: boolean };
export type Mark = { path: string; line: number; excerpt: string; question: string; snag: string; look: string[]; seen?: Seen; job?: string };
export type Answer = { thing: string; path: string; line: number; cause: string; decides: string; gone: string; change: string };
export type Walk = { status: "done" | "not-applicable"; reason: string; stops: Stop[]; marks: Mark[] };
export type Unlooked = { walk: string; why: string };
type Walked = Pick<Walk, "stops" | "marks">;
type Asked = { node: string; value: Walked & { answers: Answer[] } };
export type Placed = {
  id: string;
  path: string;
  line: number;
  excerpt: string;
  located: boolean;
  snags: ({ walk: string } & Pick<Mark, "question" | "snag" | "seen" | "job">)[];
  look: string[];
};
function fail(why: string): never {
  throw new Error(`merge-marks: ${why}`);
}
const ranges = (lines: number[], blank: (line: number) => boolean) => {
  const out: { from: number; to: number }[] = [];
  for (const n of lines) {
    const last = out.at(-1);
    let next = last ? last.to + 1 : n;
    while (next < n && blank(next)) next++;
    if (last && next === n) last.to = n;
    else out.push({ from: n, to: n });
  }
  return out;
};
// ASKED の印を付けたのは、CHANGE をたどった AI と同じ 1 つの AI である。
export const CHANGE = "change";
export const ASKED = "asked";
export const INSIDE = "inside";
// 再開した実行では、済んだ段の出力がもう一度記録されるので、段ごとに 1 件にする。
export function asked(records: Asked[]): { walks: [[string, Walked], [string, Walked]]; answers: Answer[] } {
  const once = [...new Map(records.map((record) => [record.node, record.value])).values()];
  const [first, more] = once;
  if (once.length !== 2 || !first || !more) fail(`the walk that is asked again gave ${once.length} outputs, not the walk and its answers.`);
  return {
    walks: [
      [CHANGE, first],
      [ASKED, more],
    ],
    answers: more.answers,
  };
}
// 当てはまらないと言わずに 1 か所も立ち止まらなかったシナリオと、1 つも答えなかった続きの問いは、問題が無かった物と読ませないように、見ていない物に入れる。失敗させると、済んだ AI の出力は再開しても変わらず、ほかのシナリオの印まで失う。
export function notWalked(alone: [string, Walk][], [change]: [[string, Walked], [string, Walked]], answers: Answer[]) {
  const nowhere = (walk: string, { stops }: Walked) => (stops.length === 0 ? [{ walk, why: "It stopped nowhere, so nothing was looked at on it." }] : []);
  return [
    ...alone.flatMap(([walk, it]) => (it.status === "not-applicable" ? [{ walk, why: it.reason }] : nowhere(walk, it))),
    ...nowhere(...change),
    ...(answers.length === 0 ? [{ walk: ASKED, why: "It answered about nothing the change adds, so the four questions about each added thing were not asked." }] : []),
  ];
}
export function merge(walks: [string, Walked][], root: string, diff: string) {
  const locate = locator(root, diff);
  const placed = new Map<string, Omit<Placed, "id">>();
  for (const [walk, { marks }] of walks) {
    for (const { path, line, excerpt, question, snag, look, seen, job } of marks) {
      const file = withoutDotSlash(path);
      const { lines } = locate({ file, quote: excerpt });
      const near = lines.length === 0 ? line : lines.reduce((a, b) => (Math.abs(b - line) < Math.abs(a - line) ? b : a));
      const key = JSON.stringify([file, near]);
      const place = placed.get(key) ?? { path: file, line: near, excerpt, located: false, snags: [], look: [] };
      place.located ||= lines.length > 0;
      place.snags.push({ walk, question, snag, ...(seen && { seen }), ...(job && { job }) });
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
    // リンクとサブモジュールの差分も行を足すが、中は変更ではなく、開けないか、リポジトリの外を開く。
    const text = lstatSync(`${root}/${path}`, { throwIfNoEntry: false })?.isFile() ? readFileSync(`${root}/${path}`, "utf8").split("\n") : [];
    const blank = (n: number) => text[n - 1]?.trim() === "";
    const missed = lines.filter((n) => !blank(n) && !here.some(({ from, to }) => from <= n && n <= to));
    return missed.length > 0 ? [{ path, lines: ranges(missed, blank) }] : [];
  });
  return { marks, unwalked };
}

if (import.meta.main) {
  const alone = namedInputs("merge-marks", (value): value is Walk => Array.isArray((value as Walk | null)?.stops) && Array.isArray((value as Walk).marks));
  const again = asked(JSON.parse(process.env.INPUTS_ASKED || fail("INPUTS_ASKED is not set.")));
  const inside = readRunFile<Pick<Walk, "marks"> & { not_walked: Unlooked[] }>(process.env.INPUTS_INSIDE_PATH || fail("INPUTS_INSIDE_PATH is not set."));
  const answers = again.answers.map((answer, i) => ({ id: `a${i + 1}`, ...answer, path: withoutDotSlash(answer.path) }));
  const diff = readFileSync(process.env.INPUTS_DIFF_PATH || fail("INPUTS_DIFF_PATH is not set."), "utf8");
  const not_walked = [...notWalked(alone, again.walks, again.answers), ...inside.not_walked];
  // 中に立った関数は、シナリオの問いを当てた場所ではないので、stops に数えない。
  const { marks, unwalked } = merge([...alone, ...again.walks, [INSIDE, { stops: [], marks: inside.marks }]], realpathSync(repoRoot()), diff);
  const write = (name: string, value: unknown) => writeRunReadable("merge-marks", name, value);
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(
    JSON.stringify({
      marks_path: write("marks.json", marks),
      answers_path: write("answers.json", answers),
      unwalked_path: write("unwalked.json", unwalked),
      not_walked,
    }),
  );
}
