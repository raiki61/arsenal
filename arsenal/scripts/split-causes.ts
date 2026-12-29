// 印を束ねた原因（INPUTS_CAUSES。JSON の文字列。印と、物ごとの答えは番号で指す）に番号を付け、番号を全文（INPUTS_MARKS と INPUTS_ANSWERS のパスのファイル）に戻して、種類（INPUTS_KINDS。JSON の文字列）ごとのファイルに分ける。固まり（どこに、いくつのシナリオと印が集まったか。見せた相手ごとに、見えている場所と訳がいくつ集まったか）も数える。
// どの印も、ちょうど 1 つの原因に入ったかを確かめる。答えは、困る事の無い物が多いので、使われなくても数えない。合わない物があっても失敗させず、misplaced で返す。失敗させると、合った印の結果まで失うため。
import type { Answer, Placed } from "./merge-marks";
import { readRunFile, writeRunReadable } from "./run-file";

export type Told = Answer & { id: string };
export type Named = { kind: string; cause: string; marks: string[]; answers: string[] };
export type Cause = { id: string; kind: string; cause: string; marks: Placed[]; answers: Told[] };
function fail(why: string): never {
  throw new Error(`split-causes: ${why}`);
}
// 続きの問いで付けた印（asked）は、たどった時（change）と同じ 1 つの AI の物なので、固まりを数えるときは 1 つにする。
const walkers = (marks: Placed[]) => [...new Set(walksOf(marks).map((walk) => (walk === "asked" ? "change" : walk)))];
export const walksOf = (marks: Placed[]) => [...new Set(marks.flatMap((mark) => mark.snags.map(({ walk }) => walk)))];
// 見せた相手は、AI の呼び名が揺れるので、見せているファイルでまとめる。前からの物は、変更が入れた物と分けて数える。
function shown(marks: Placed[]) {
  const all = marks.flatMap(({ path, line, snags }) => snags.flatMap(({ seen }) => (seen ? [{ ...seen, at: `${path}:${line}`, file: seen.from.match(/[^\s(`'"]+(?=:\d+)/)?.[0] ?? seen.from }] : [])));
  const group = (rows: typeof all) =>
    [...Map.groupBy(rows, ({ file }) => file)]
      .map(([from, here]) => ({
        from,
        names: [...new Set(here.map((row) => row.from))],
        places: [...new Set(here.map(({ at }) => at))],
        whys: Object.fromEntries([...Map.groupBy(here, ({ why }) => why)].map(([why, rows]) => [why, new Set(rows.map(({ at }) => at)).size])),
      }))
      .sort((a, b) => b.places.length - a.places.length);
  return { by_change: group(all.filter(({ before }) => !before)), before: group(all.filter(({ before }) => before)) };
}
export function split(named: Named[], marks: Placed[], answers: Told[]) {
  const told = new Map(answers.map((answer) => [answer.id, answer]));
  const byId = new Map(marks.map((mark) => [mark.id, mark]));
  const causes: Cause[] = named.map(({ kind, cause, marks: ids, answers: tellers }, i) => ({
    id: `c${i + 1}`,
    kind,
    cause,
    marks: [...new Set(ids)].flatMap((id) => byId.get(id) ?? []),
    answers: [...new Set(tellers)].flatMap((id) => told.get(id) ?? []),
  }));
  const used = named.flatMap((cause) => [...new Set(cause.marks)]);
  const misplaced = {
    missing: marks.filter(({ id }) => !used.includes(id)),
    repeated: marks.filter(({ id }) => used.filter((x) => x === id).length > 1),
    unknown: [...used.filter((id) => !byId.has(id)), ...named.flatMap((cause) => cause.answers.filter((id) => !told.has(id)))],
    ungrounded: causes.filter((cause) => cause.marks.length === 0 && cause.answers.length === 0).map(({ id }) => id),
  };
  const kindsOf = (ids: string[]) => [...new Set(causes.filter((cause) => cause.marks.some(({ id }) => ids.includes(id))).map(({ kind }) => kind))];
  const row = <T extends object>(at: T, here: Placed[]) => ({ ...at, marks: here.reduce((n, { snags }) => n + snags.length, 0), walks: walkers(here), kinds: kindsOf(here.map(({ id }) => id)) });
  const files = [...new Set(marks.map(({ path }) => path))];
  const clusters = {
    shown: shown(marks),
    places: marks
      .map((mark) => row({ path: mark.path, line: mark.line }, [mark]))
      .filter(({ walks }) => walks.length > 1)
      .sort((a, b) => b.walks.length - a.walks.length || b.marks - a.marks),
    files: files
      .map((path) =>
        row(
          { path },
          marks.filter((mark) => mark.path === path),
        ),
      )
      .sort((a, b) => b.marks - a.marks),
    kinds: [...new Set(causes.map(({ kind }) => kind))].map((kind) => {
      const mine = causes.filter((cause) => cause.kind === kind);
      return { kind, causes: mine.length, places: new Set(mine.flatMap(({ marks }) => marks.map(({ id }) => id))).size };
    }),
  };
  return { causes, misplaced, clusters };
}

if (import.meta.main) {
  const env = (name: string) => process.env[name] || fail(`${name} is not set.`);
  const kinds: string[] = JSON.parse(env("INPUTS_KINDS"));
  const { causes: named }: { causes: Named[] } = JSON.parse(env("INPUTS_CAUSES"));
  const other = named.filter(({ kind }) => !kinds.includes(kind));
  if (other.length > 0) fail(`causes of a kind nobody looks at: ${other.map(({ kind }) => kind).join(", ")}.`);
  const { causes, misplaced, clusters } = split(named, readRunFile<Placed[]>(env("INPUTS_MARKS")), readRunFile<Told[]>(env("INPUTS_ANSWERS")));
  const write = (name: string, value: unknown) => writeRunReadable("split-causes", name, value);
  const paths = Object.fromEntries(
    kinds.map((kind) => {
      const mine = causes.filter((cause) => cause.kind === kind);
      return [kind, mine.length > 0 ? write(`${kind}.json`, mine) : ""];
    }),
  );
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify({ any: causes.length > 0, paths, clusters_path: write("clusters.json", clusters), causes_path: write("causes.json", { causes, misplaced }) }));
}
