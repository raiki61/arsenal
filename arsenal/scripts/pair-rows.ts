// 問題の種類（INPUTS_CLASSES のパスのファイルの classes）ごとに、比べる世の中のやり方を組む: 見つかった世の中のやり方（INPUTS_FOUND）に R1 から番号を付け、照合（INPUTS_CHECKED）に残った抜き書きだけを出どころに残す。
// 見つかった行で出どころが残った物は web、ほかは knowledge の印を付ける。INPUTS_FOUND に答えの無い種類と、行を 1 つも返さなかった種類は、missing に訳を書く。
// 返す物: path（ARTIFACTS_DIR/pair/classes.json のパス。中身は、classes〔出どころの URL と抜き書きを持つ全部〕と notes〔依存か製品の行が無い種類と、抜き書きに無い id を出どころに挙げた行〕）、
//   compare（classes から、種類の id、問題、変更の仕組み、行の欄だけを残し、出どころを除いた物。比べる AI のプロンプトに入れる）。classes と notes は実行の入力につれて育つので、ファイルで渡す（run-file.ts）。
import { readRunFile, writeRunFile } from "./run-file";

type Row = { kind: string; name: string; version: string; layer: string; practice: string; sources: string[]; found: boolean };
type Found = { id: string; excerpts: { id: string; url: string; excerpt: string }[]; rows: Row[] };
const read = (name: string) => JSON.parse(process.env[name] || "null") ?? fail(`${name} is not set.`);
function fail(why: string): never {
  throw new Error(`pair-rows: ${why}`);
}
const { classes }: { classes: { id: string; problem: string; deps: { name: string }[]; members: unknown[] }[] } = readRunFile(process.env.INPUTS_CLASSES || fail("INPUTS_CLASSES is not set."));
const found: Found[] = read("INPUTS_FOUND").classes;
const status: Record<string, { state: string }> = read("INPUTS_CHECKED").status;
const notes: string[] = [];
const paired = classes.map((c) => {
  const f = found.find((x) => x.id === c.id);
  if (!f || f.rows.length === 0) return { ...c, rows: [], missing: f ? "the searcher returned no row for this class" : "the searcher returned nothing for this class" };
  const rows = f.rows.map((w, i) => {
    const dangling = w.sources.filter((id) => !f.excerpts.some((x) => x.id === id));
    if (dangling.length) notes.push(`${c.id}/R${i + 1}: sources ${JSON.stringify(dangling)} name no excerpt`);
    const kept = [...new Set(w.sources)].filter((id) => status[`${c.id}/${id}`]?.state === "kept");
    const sources = f.excerpts.filter((x) => kept.includes(x.id)).map(({ url, excerpt }) => ({ url, excerpt }));
    return { id: `R${i + 1}`, ...w, sources, basis: w.found && sources.length ? "web" : "knowledge" };
  });
  for (const dep of c.deps) if (!f.rows.some((w) => w.kind === "dependency" && w.name.toLowerCase() === dep.name.toLowerCase())) notes.push(`${c.id}: no row for the dependency ${dep.name}`);
  if (!f.rows.some((w) => w.kind === "product")) notes.push(`${c.id}: no product row`);
  return { ...c, rows, missing: "" };
});
const slim = paired.filter((c) => c.missing === "").map((c) => ({ id: c.id, problem: c.problem, members: c.members, rows: c.rows.map(({ sources, ...row }) => row) }));
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ path: writeRunFile("pair", "classes.json", { classes: paired, notes }), compare: slim }));
