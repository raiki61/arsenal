// 問題の種類（INPUTS_CLASSES の classes）ごとに、比べる相手の行を組む: 探す役の行（INPUTS_FOUND）に R1 から番号を付け、照合（INPUTS_CHECKED）に残った抜き書きだけを出どころに残し、
// 一般の構造を描く役の答え（INPUTS_GENERAL）を G の行にして足す。出どころが残った行は web、残らない行は knowledge の印を付ける。
// 合わない事のある行は、印を付けて残す: 合わない事を言う行の抜き書きが 1 つも残らなければ not_applies_unchecked。探す役が答えなかった種類は、missing に訳を書く。
// 返す物: classes（出どころの URL と抜き書きを持つ全部）、compare（同じ物から、種類の id、問題、依頼の行、行の欄だけを残し、出どころと検索語を除いた物）、notes（依存か製品か一般の構造の行が無い種類）。
type Row = { kind: string; name: string; version: string; layer: string; practice: string; sources: string[]; applies: string; not_applies: string; found: boolean; searched: string[] };
type Found = { id: string; excerpts: { id: string; url: string; excerpt: string }[]; rows: Row[] };
const read = (name: string) => JSON.parse(process.env[name] || "null") ?? fail(`${name} is not set.`);
function fail(why: string): never {
  throw new Error(`pair-rows: ${why}`);
}
const { classes }: { classes: { id: string; problem: string; deps: { name: string }[]; members: unknown[] }[] } = read("INPUTS_CLASSES");
const found: Found[] = read("INPUTS_FOUND").classes;
const general: { id: string; general: string; layer: string; not_found: boolean }[] = read("INPUTS_GENERAL").classes;
const status: Record<string, { state: string }> = read("INPUTS_CHECKED").status;
const notes: string[] = [];
const BLIND = { id: "G", kind: "general", name: "blind", version: "", sources: [], applies: "", not_applies: "", searched: [], basis: "knowledge", not_applies_unchecked: false };
const paired = classes.map((c) => {
  const f = found.find((x) => x.id === c.id);
  if (!f) return { ...c, rows: [], missing: "the searcher returned nothing for this class" };
  const rows = f.rows.map((w, i) => {
    const kept = [...new Set(w.sources)].filter((id) => status[`${c.id}/${id}`]?.state === "kept");
    const sources = f.excerpts.filter((x) => kept.includes(x.id)).map(({ url, excerpt }) => ({ url, excerpt }));
    const unchecked = w.not_applies.trim() !== "" && sources.length === 0;
    return { id: `R${i + 1}`, ...w, sources, basis: sources.length ? "web" : "knowledge", not_applies_unchecked: unchecked };
  });
  for (const dep of c.deps) if (!f.rows.some((w) => w.kind === "dependency" && w.name.toLowerCase() === dep.name.toLowerCase())) notes.push(`${c.id}: no row for the dependency ${dep.name}`);
  if (!f.rows.some((w) => w.kind === "product")) notes.push(`${c.id}: no product row`);
  const g = general.find((x) => x.id === c.id);
  if (!g || g.general.trim() === "") notes.push(`${c.id}: no general structure was drawn`);
  const blind = g && g.general.trim() !== "" ? [{ ...BLIND, layer: g.layer, practice: g.general, found: !g.not_found }] : [];
  return { ...c, rows: [...rows, ...blind], missing: "" };
});
const slim = paired.filter((c) => c.missing === "").map((c) => ({ id: c.id, problem: c.problem, members: c.members, rows: c.rows.map(({ sources, searched, ...row }) => row) }));
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ classes: paired, compare: slim, notes }));

export {}; // モジュールにして、ほかのスクリプトと名前をぶつけない
