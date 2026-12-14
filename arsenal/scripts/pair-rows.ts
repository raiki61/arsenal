// 問題の種類（INPUTS_CLASSES のパスのファイルの classes）ごとに、比べる世の中のやり方を組む: 見つかった世の中のやり方（INPUTS_FOUND）に R1 から番号を付け、照合（INPUTS_CHECKED）に残った抜き書きだけを出どころに残す。
// 見つかった行で出どころが残った物は web、ほかは knowledge の印を付ける。INPUTS_FOUND に答えの無い種類と、行を 1 つも返さなかった種類は、missing に訳を書く。
// 種類ごとに、その分野の地図（INPUTS_MAPS のパスのファイルの maps。分野の地図を作る繰り返しが、分野ごとに地図と差のファイルのパスを控えた物。形は keep-map の頭のコメント）の上の置き場を付ける（placeOn）。
//   置き場（placed）は、地図の差（控えの diff のファイル）の、対応のある組のうち、こちらの項目の根拠の字が、その種類の変更の仕組み（INPUTS_NAMES の lines）のどれかの字に在る物で、仕組みの番号（n）を付ける。
//   こちらにだけある物（alone）は、地図の差の、対応の無いこちらの項目のうち、根拠の字が、その種類の変更の仕組みの字に在る物で、仕組みの番号と、世界の代わりのやり方（あれば）を付ける。地図の上に当たる項目が無い所に、変更がいることを言う。
//   隣の無い物（nearby）は、地図の差の、こちらに無い世界の項目のうち、置き場と同じ行にある物である（地図の行は、分野と、その上と下の領域）。置き場が無い種類は、隣も空にする。
//   地図の控えが無い分野（繰り返しの回数の上限に届いて作らなかった分野）の種類は、置き場の代わりに訳（failed）を付ける。
// 返す物: path（ARTIFACTS_DIR/pair/classes.json のパス。中身は、classes〔出どころの URL と抜き書き、地図の置き場と地図のファイルのパスを持つ全部〕と notes〔依存か製品の行が無い種類と、抜き書きに無い id を出どころに挙げた行〕）、
//   compare（classes から、種類の id、問題、変更の仕組み、地図の上の置き場、行の欄だけを残し、出どころを除いた物。比べる AI のプロンプトに入れる）。classes と notes は実行の入力につれて育つので、ファイルで渡す（run-file.ts）。
import { readRunFile, writeRunFile } from "./run-file";

type Row = { kind: string; name: string; version: string; layer: string; practice: string; sources: string[]; found: boolean };
type Found = { id: string; excerpts: { id: string; url: string; excerpt: string }[]; rows: Row[] };
type Placed = { quotes: string[]; world: string; world_name: string; row: string; ours_column: string; world_column: string };
type Lacking = { world: string; name: string; row: string; column: string; reading: string };
type Kept = { field: string; map: string; diff: string };
type Alone = { quotes: string[]; ours: string; name: string; row: string; alternative: { world: string; name: string } | null };
type MapDiff = { placed: Placed[]; lacking: Lacking[]; ours_only: Alone[] };
type Line = { n: number; where: string; text: string };
const read = (name: string) => JSON.parse(process.env[name] || "null") ?? fail(`${name} is not set.`);
function fail(why: string): never {
  throw new Error(`pair-rows: ${why}`);
}
const squash = (text: string) => text.replace(/\s+/g, " ").trim();
// 種類の地図の上の置き場。字の照らし方は、こちらの断面の根拠を確かめる所（check-ours）と同じく、空白を詰めて字のまま在るかを見る。
// 差のファイルは read で読む（控えは、地図と差の中身をパスで持つ。keep-map の頭のコメント）。
export function placeOn(field: string, kept: Kept | undefined, lines: Line[], read: (path: string) => MapDiff) {
  if (!kept) return { field, failed: "no map was made for this field" };
  const diff = read(kept.diff);
  const ns = new Set(lines.map((l) => l.n));
  const of = (q: string) => lines.filter((l) => squash(`${l.where} ${l.text}`).includes(squash(q)) || squash(JSON.stringify(l)).includes(squash(q))).map((l) => l.n);
  const hits = (quotes: string[]) => [...new Set(quotes.filter((q) => q.trim() !== "").flatMap(of))].filter((n) => ns.has(n));
  const placed = diff.placed.flatMap((p) => hits(p.quotes).map((n) => ({ n, world: p.world, world_name: p.world_name, row: p.row, world_column: p.world_column, ours_column: p.ours_column })));
  const alone = diff.ours_only.flatMap((o) => hits(o.quotes).map((n) => ({ n, name: o.name, row: o.row, alternative: o.alternative })));
  const rows = new Set(placed.map((p) => p.row));
  const nearby = diff.lacking.filter((l) => rows.has(l.row)).map(({ world, name, row, column, reading }) => ({ world, name, row, column, reading }));
  return { field, map: kept.map, placed, alone, nearby };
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
  // 比べる AI には、地図のファイルのパスを渡さない（読む道具を持たないので、パスは使えない）。
  const slim = paired
    .filter((c) => c.missing === "")
    .map((c) => ({
      id: c.id,
      problem: c.problem,
      members: c.members,
      map: "map" in c.map ? { field: c.map.field, placed: c.map.placed, alone: c.map.alone, nearby: c.map.nearby } : c.map,
      rows: c.rows.map(({ sources, ...row }) => row),
    }));
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ path: writeRunFile("pair", "classes.json", { classes: paired, notes }), compare: slim }));
}
