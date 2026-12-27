// 分野の地図（INPUTS_MAP のパスのファイル。形は place-items の頭のコメント）に、狙って探す段が見つけた項目（INPUTS_HUNTED の items、candidates、misses）を足し、地図と同じ形で返す。
// id の頭に + を付けるのは、地図の id と重ねないため。
// 見つからなかった所（misses）を、探した語と一緒に trail に足すのは、「無い」と言う所に、探した跡を残すため（issue #168）。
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
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify({ path, ...result }));
}
