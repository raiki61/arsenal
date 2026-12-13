// 分野の地図（INPUTS_MAP のパスのファイル。形は place-items の頭のコメント）に、狙って探す段が見つけた項目（INPUTS_HUNTED の items、candidates、misses）を足す。
// 足す項目は、抜き書きを同じ URL から取り直して照合し、共有の field-items の決め方で、残す物と外す物と区分を決める（地図を組むスクリプトと同じ決め方）。
// 足す項目の id は、地図の id と重ならないよう、頭に + を付ける。searched は、狙って探す段の検索の候補（candidates）にある URL かで決める。
// 見つからなかった所（misses）は、探した語と一緒に、地図の trail に足す（「無い」と言う所に、探した跡を残すため。取り込んだ考えの元は、オーナーの調べものの手順。issue #168）。
// 返す物: 地図と同じ形（path は、足した後の地図を書いたファイル）と、added（足した項目の数）。
import { countSources, gridOf, type Item, type Kept, keep, type Row } from "./field-items";
import { pageText, recheck } from "./recheck-excerpts";
import { readRunFile, writeRunFile } from "./run-file";

type Map = { rows: Row[]; items: Kept[]; dropped: unknown[]; unchecked: number; sources: { candidates: number }; trail: { target: string; queries: string[] }[] };
type Hunted = { items: Item[]; candidates: { url: string }[]; misses: { target: string; queries: string[] }[] };
function fail(why: string): never {
  throw new Error(`add-items: ${why}`);
}
export const renamed = (items: Item[]) => items.map((i) => ({ ...i, id: `+${i.id}` }));
export function add(map: Map, hunted: Hunted, status: Parameters<typeof keep>[2]) {
  const { kept, dropped, unchecked } = keep(
    map.rows,
    renamed(hunted.items),
    status,
    hunted.candidates.map((c) => c.url),
  );
  const items = [...map.items, ...kept];
  return {
    ...map,
    items,
    dropped: [...map.dropped, ...dropped],
    unchecked: map.unchecked + unchecked,
    grid: gridOf(map.rows, items),
    sources: countSources(map.sources.candidates + hunted.candidates.length, items),
    trail: [...map.trail, ...hunted.misses],
    added: kept.length,
  };
}

if (import.meta.main) {
  const map = readRunFile<Map>(process.env.INPUTS_MAP || fail("INPUTS_MAP is not set."));
  const hunted: Hunted = JSON.parse(process.env.INPUTS_HUNTED || "null") ?? fail("INPUTS_HUNTED is not set.");
  const status = await recheck(renamed(hunted.items), pageText);
  const result = add(map, hunted, status);
  const path = writeRunFile("add-items", "map.json", result);
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ path, ...result }));
}
