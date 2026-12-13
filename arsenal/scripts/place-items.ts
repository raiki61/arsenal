// 分野の地図（1 つの観点で切った断面）を組む。地図を作る役が返した物（INPUTS_DRAWN の viewpoint、scope、rows、items）の抜き書きを、同じ URL から取り直して照合し、
// 抜き書きが 1 つも残らなかった項目と、無い行を指す項目を外し、両端の項目が残り、抜き書きが 1 つ以上残ったつながり（links）だけを残し、残った項目ごとに、残った抜き書きの出どころの種類（kind）から、誰が作っているかの区分（column）を決める。
// 頭に、分野の 1 文（INPUTS_FIELD）、観点の名前（INPUTS_VIEWPOINT）、組んだ日（made。UTC の日付）を付ける。役が使った観点の名前が渡した名前と違えば、組まずに失敗する。
// 残った抜き書きごとに、その URL が、検索で見つけた候補（INPUTS_CANDIDATES の candidates）にあるか（searched）を付け、候補の数と、検索で見つけた出どころの残った数を返す。
//   同じ URL かは、# より後と末尾の / を外し、host を小文字にして比べる。候補が 1 つも無いか、検索で見つけた出どころが 1 つも残らなければ、組まずに失敗する（地図がモデルの知っている物に閉じたと見る。オーナーの判断、issue #168）。
//   検索での発見を役の手順の文で頼まず、ここで数えて求める訳: モデルの知識は学んだ時期より古く、検索での発見はモデルを替えても要る（方式設計書の「設計の考え方」の 3）。
// 取り直しと照合は、抜き書きを取り直すスクリプト（recheck-excerpts）の関数をそのまま使う（照合のやり方を 2 つにしない）。項目を、そちらの言う種類（1 つの id と抜き書きの並び）として渡す。
// 区分の決め方と、項目を残す決め方は、共有の field-items の頭のコメントにある。
// 返す物（地図は実行の入力につれて育つので、ファイルにも書き、パスを返す。開発ルールの「値の渡し方は、型を付けた JSON とファイルの 2 通りにする」）:
//   path、field、viewpoint、made、scope、rows、items（残った項目。抜き書きは残った物だけで、searched 付き）、links（残ったつながり。同じ形の抜き書き付き）、dropped（外した項目とつながりと訳）、unchecked（上限を超えて照合しなかった抜き書きの数）、
//   sources（candidates: 候補の数、searched: 残った抜き書きのうち候補の URL の物の数、remembered: 候補に無い URL の物の数）、
//   grid（行ごとに、区分ごとの項目の id と名前の並び。行の順は rows のまま）、trail（狙って探して見つからなかった所と、探した語。ここでは空）。
import { countSources, gridOf, type Item, keep, type Link, linkGroup, type Row, unique, urlKey } from "./field-items";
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
  const ends = new Set(kept.map((i) => i.id));
  const keptLinks = [];
  for (const l of links) {
    const left = l.excerpts.filter((x) => (status[`~${l.id}/${x.id}`] ?? fail(`no recheck status for link ${l.id}/${x.id}.`)).state === "kept");
    const name = `${l.from} ${l.relation} ${l.to}`;
    if (!ends.has(l.from) || !ends.has(l.to)) dropped.push({ id: l.id, name, reasons: [{ excerpt: "", state: "dropped", why: "an end is not a kept item" }] });
    else if (left.length === 0) dropped.push({ id: l.id, name, reasons: [{ excerpt: "", state: "dropped", why: "no excerpt of the link was found again" }] });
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
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ path, ...map }));
}
