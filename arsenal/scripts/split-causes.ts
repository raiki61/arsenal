// 印を束ねた原因（INPUTS_CAUSES。JSON の字。印は番号で指す）に番号を付け、番号を印の全文（INPUTS_MARKS のパスのファイル）に戻して、種類（INPUTS_KINDS。JSON の字）ごとのファイルに分ける。固まり（どこに、いくつの道と印が集まったか）も数える。
// どの印も、ちょうど 1 つの原因に入ったかを確かめる。合わない印があっても失敗させず、misplaced で返す。後の段に、歩いた結果の全部が届かなくなるため。黙って通さない役は、misplaced が持つ。
// 数を AI に数えさせずにここで出すのは、数え違いを、固まりと取り違えないため。
import type { Placed } from "./merge-marks";
import { readRunFile, writeRunText } from "./run-file";

export type Named = { kind: string; cause: string; marks: string[] };
export type Cause = { id: string; kind: string; cause: string; marks: Placed[] };
function fail(why: string): never {
  throw new Error(`split-causes: ${why}`);
}
export const walksOf = (marks: Placed[]) => [...new Set(marks.flatMap((mark) => mark.snags.map(({ walk }) => walk)))];
export function split(named: Named[], marks: Placed[]) {
  const byId = new Map(marks.map((mark) => [mark.id, mark]));
  const causes: Cause[] = named.map(({ kind, cause, marks: ids }, i) => ({ id: `c${i + 1}`, kind, cause, marks: [...new Set(ids)].flatMap((id) => byId.get(id) ?? []) }));
  const used = named.flatMap((cause) => [...new Set(cause.marks)]);
  const misplaced = {
    missing: marks.filter(({ id }) => !used.includes(id)),
    repeated: marks.filter(({ id }) => used.filter((x) => x === id).length > 1),
    unknown: used.filter((id) => !byId.has(id)),
  };
  const kindsOf = (ids: string[]) => [...new Set(causes.filter((cause) => cause.marks.some(({ id }) => ids.includes(id))).map(({ kind }) => kind))];
  const row = <T extends object>(at: T, here: Placed[]) => ({ ...at, marks: here.reduce((n, { snags }) => n + snags.length, 0), walks: walksOf(here), kinds: kindsOf(here.map(({ id }) => id)) });
  const files = [...new Set(marks.map(({ path }) => path))];
  const clusters = {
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
  const { causes, misplaced, clusters } = split(named, readRunFile<Placed[]>(env("INPUTS_MARKS")));
  const write = (name: string, value: unknown) => writeRunText("split-causes", name, JSON.stringify(value, null, 2));
  const paths = Object.fromEntries(
    kinds.map((kind) => {
      const mine = causes.filter((cause) => cause.kind === kind);
      return [kind, mine.length > 0 ? write(`${kind}.json`, mine) : ""];
    }),
  );
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify({ paths, clusters_path: write("clusters.json", clusters), causes_path: write("causes.json", { causes, misplaced }) }));
}
