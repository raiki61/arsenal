// 問題の種類（INPUTS_CLASSES のパスのファイル）ごとに、見つかった世の中のやり方（INPUTS_FOUND）を行として組み、照合（INPUTS_CHECKED）に残った抜き書きだけを出どころに残す。見つかった行（found）で出どころが残った物は web、ほかは knowledge の印を付ける。
// 種類ごとに、その分野の地図（INPUTS_MAPS のパスのファイル。形は keep-map の頭のコメント）の上の位置を付ける（placeOn）。こちらの項目を種類に結ぶのは、根拠の一節の名（where）が、種類の変更の仕組みの行（INPUTS_NAMES の lines）の where と同じことによる。
//   placed は地図に当たる項目がある物、alone はこちらにだけある物、nearby は、placed と同じ行にある、こちらに無い世界の項目。
//   地図の無い分野（扱う分野の数の上限より後の分野〔list-fields〕と、地図のできなかった分野〔split-maps〕）の種類は、代わりに訳（failed）を付ける。
// 返す物: path（中身は、classes〔全部〕と notes〔依存か製品の行が無い種類など、欠けの訳〕）と、compare（比べる AI のプロンプトに入れるので、classes から、行の無い種類と、出どころなどを除いた物）。
import type { Kept } from "./keep-map";
import { readRunFile, writeRunFile } from "./run-file";

type Row = { kind: string; name: string; version: string; layer: string; practice: string; sources: string[]; found: boolean };
type Found = { id: string; excerpts: { id: string; url: string; excerpt: string }[]; rows: Row[] };
type Placed = { wheres: string[]; world: string; world_name: string; row: string; ours_column: string; world_column: string };
type Lacking = { world: string; name: string; row: string; column: string; reading: string };
type Alone = { wheres: string[]; ours: string; name: string; row: string; alternative: { world: string; name: string } | null };
type MapDiff = { placed: Placed[]; lacking: Lacking[]; ours_only: Alone[] };
type Line = { n: number; where: string; text: string };
const read = (name: string) => JSON.parse(process.env[name] || "null") ?? fail(`${name} is not set.`);
function fail(why: string): never {
  throw new Error(`pair-rows: ${why}`);
}
export function placeOn(field: string, kept: Kept | undefined, lines: Line[], read: (path: string) => MapDiff) {
  if (!kept) return { field, failed: "no map was made for this field" };
  const diff = read(kept.diff);
  const hits = (wheres: string[]) => lines.filter((l) => wheres.includes(l.where)).map((l) => l.n);
  const placed = diff.placed.flatMap((p) => hits(p.wheres).map((n) => ({ n, world: p.world, world_name: p.world_name, row: p.row, world_column: p.world_column, ours_column: p.ours_column })));
  const alone = diff.ours_only.flatMap((o) => hits(o.wheres).map((n) => ({ n, name: o.name, row: o.row, alternative: o.alternative })));
  const rows = new Set(placed.map((p) => p.row));
  const nearby = diff.lacking.filter((l) => rows.has(l.row)).map(({ world, name, row, column, reading }) => ({ world, name, row, column, reading }));
  return { field, placed, alone, nearby };
}
if (import.meta.main) {
  const { classes }: { classes: { id: string; problem: string; field: string; deps: { name: string }[]; members: { n: number }[] }[] } = readRunFile(
    process.env.INPUTS_CLASSES || fail("INPUTS_CLASSES is not set."),
  );
  const maps: Kept[] = readRunFile<{ maps: Kept[] }>(process.env.INPUTS_MAPS || fail("INPUTS_MAPS is not set.")).maps;
  const lines: Line[] = read("INPUTS_NAMES").lines;
  const found: Found[] = read("INPUTS_FOUND").classes;
  const status: Record<string, { state: string }> = read("INPUTS_CHECKED").status;
  const notes: string[] = [];
  const paired = classes.map((c) => {
    const f = found.find((x) => x.id === c.id);
    const ns = new Set(c.members.map((m) => m.n));
    const map = placeOn(
      c.field,
      maps.find((m) => m.field === c.field),
      lines.filter((l) => ns.has(l.n)),
      readRunFile,
    );
    if ("failed" in map) notes.push(`${c.id}: no map for the field "${c.field}": ${map.failed}`);
    if (!f || f.rows.length === 0) return { ...c, map, rows: [], missing: f ? "the searcher returned no row for this class" : "the searcher returned nothing for this class" };
    const rows = f.rows.map((w, i) => {
      const dangling = w.sources.filter((id) => !f.excerpts.some((x) => x.id === id));
      if (dangling.length) notes.push(`${c.id}/R${i + 1}: sources ${JSON.stringify(dangling)} name no excerpt`);
      const kept = [...new Set(w.sources)].filter((id) => status[`${c.id}/${id}`]?.state === "kept");
      const sources = f.excerpts.filter((x) => kept.includes(x.id)).map(({ url, excerpt }) => ({ url, excerpt }));
      return { id: `R${i + 1}`, ...w, sources, basis: w.found && sources.length ? "web" : "knowledge" };
    });
    for (const dep of c.deps) if (!f.rows.some((w) => w.kind === "dependency" && w.name.toLowerCase() === dep.name.toLowerCase())) notes.push(`${c.id}: no row for the dependency ${dep.name}`);
    if (!f.rows.some((w) => w.kind === "product")) notes.push(`${c.id}: no product row`);
    return { ...c, map, rows, missing: "" };
  });
  const slim = paired
    .filter((c) => c.missing === "")
    .map((c) => ({
      id: c.id,
      problem: c.problem,
      members: c.members,
      map: c.map,
      rows: c.rows.map(({ sources, ...row }) => row),
    }));
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify({ path: writeRunFile("pair", "classes.json", { classes: paired, notes }), compare: slim }));
}
