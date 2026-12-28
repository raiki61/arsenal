// 分野の地図（1 つの観点で切った断面）を組む。地図を作る役が返した物（INPUTS_DRAWN）の抜き書きを取り直して照合し、残った物だけで組む。
// 区分の決め方と、項目を残す決め方は field-items に、取り直しと照合は recheck-excerpts にある（やり方を 2 つにしない）。
// 残った抜き書きごとに、その URL が、検索で見つけた候補（INPUTS_CANDIDATES）にあるか（searched）を付ける。候補が無いか、検索で見つけた出どころが 1 つも残らなければ、組まずに失敗する（地図がモデルの知っている物に閉じたと見る。オーナーの判断、issue #168）。
//   検索での発見を役の手順の文で頼まず、ここで数えて求めるのは、モデルの知識が学んだ時期より古く、モデルを替えても要るため（方式設計書の「設計の考え方」の 3）。
// 返す物（同じ物をファイルにも書き、そのパス path を足す）:
//   field（分野の 1 文）、viewpoint（観点の名前）、made（組んだ日。UTC）、scope、rows、items（残った項目。column は区分）、links（残ったつながり）、dropped（外した項目とつながりと訳）、unchecked（上限を超えて照合しなかった抜き書きの数）、
//   sources（candidates: 候補の数、searched: 残った抜き書きのうち候補の URL の物の数、remembered: 候補に無い URL の物の数）、grid（行と区分ごとの項目）、trail（狙って探して見つからなかった所と、探した語。ここでは空）。
import { countSources, gridOf, type Item, keep, type Link, linkGroup, pruneLinks, type Row, unique, urlKey } from "./field-items";
import { pageText, recheck, type Status } from "./recheck-excerpts";
import { writeRunFile } from "./run-file";

function fail(why: string): never {
  throw new Error(`place-items: ${why}`);
}
export function place(rows: Row[], items: Item[], links: Link[], status: Record<string, Status>, candidates: string[]) {
  unique(
    "rows",
    rows.map((r) => r.id),
  );
  const found = new Set(candidates.map(urlKey));
  const { kept, dropped, unchecked } = keep(rows, items, status, candidates);
  const ended = pruneLinks(links, kept);
  dropped.push(...ended.dropped);
  const keptLinks = [];
  for (const l of ended.links) {
    const left = l.excerpts.filter((x) => (status[`~${l.id}/${x.id}`] ?? fail(`no recheck status for link ${l.id}/${x.id}.`)).state === "kept");
    if (left.length === 0) dropped.push({ id: l.id, name: `${l.from} ${l.relation} ${l.to}`, reasons: [{ excerpt: "", state: "dropped", why: "no excerpt of the link was found again" }] });
    else keptLinks.push({ ...l, excerpts: left.map((x) => ({ ...x, searched: found.has(urlKey(x.url)) })) });
  }
  const sources = countSources(found.size, kept);
  if (found.size === 0) fail("the search found no candidate source.");
  if (sources.searched === 0) fail("no source found by search is left in the map; it rests only on pages the model already knew.");
  return { rows, items: kept, links: keptLinks, dropped, unchecked, grid: gridOf(rows, kept), sources, trail: [] as { target: string; queries: string[] }[] };
}

if (import.meta.main) {
  const drawn: { viewpoint: string; scope: string; rows: Row[]; items: Item[]; links: Link[] } = JSON.parse(process.env.INPUTS_DRAWN || "null") ?? fail("INPUTS_DRAWN is not set.");
  const given = (name: string) => (process.env[name] ?? "").trim() || fail(`${name} is not set or empty.`);
  const field = given("INPUTS_FIELD");
  const viewpoint = given("INPUTS_VIEWPOINT");
  if (drawn.viewpoint !== viewpoint) fail(`the map was drawn by viewpoint "${drawn.viewpoint}", not "${viewpoint}" (empty when no viewpoint has that name).`);
  const found: { candidates: { url: string }[] } = JSON.parse(process.env.INPUTS_CANDIDATES || "null") ?? fail("INPUTS_CANDIDATES is not set.");
  const status = await recheck([...drawn.items, ...drawn.links.map(linkGroup)], pageText);
  const map = {
    field,
    viewpoint,
    made: new Date().toISOString().slice(0, 10),
    scope: drawn.scope,
    ...place(
      drawn.rows,
      drawn.items,
      drawn.links,
      status,
      found.candidates.map((c) => c.url),
    ),
  };
  const path = writeRunFile("place-items", "map.json", map);
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify({ path, ...map }));
}
