// 分野の地図（INPUTS_MAP のパスのファイル。形は place-items の頭のコメント）の空いた所と、知識だけの見立て（INPUTS_GUESS）を、狙って探す段に渡す形にする。
// 空いた所は、項目の無い行と区分の組（empty）と、項目の無い時期（phases）である。unplaced は、誰が作るかを言わない区分なので数えない。
//   時期でも切るのは、行ごとに項目があっても、ある時期の物が丸ごと無いことがあるため（issue #168）。区分ごとには分けない（狙って探す所が増えすぎる）。
// 見立てのどれが地図に無いかは、名前の意味で決まるので、ここでは決めず、見立ての全部（guessed）を渡す（探す段が見比べる）。
import { type Column, PHASES } from "./field-items";
import { readRunFile } from "./run-file";

type Grid = { row: string; name: string; cells: Record<Column, { id: string; name: string }[]> }[];
function fail(why: string): never {
  throw new Error(`find-gaps: ${why}`);
}
const SEARCHED: Column[] = ["product", "parts", "own"];
type Item = { phase: string; column: Column };
export function gaps(grid: Grid, items: Item[]) {
  const rows = grid.map((g) => ({ row: g.row, name: g.name, cells: Object.fromEntries(Object.entries(g.cells).map(([c, items]) => [c, items.map((i) => i.name)])) }));
  const empty = grid.flatMap((g) => SEARCHED.filter((c) => (g.cells[c] ?? []).length === 0).map((column) => ({ row: g.row, name: g.name, column })));
  const phases = PHASES.filter((phase) => !items.some((i) => i.phase === phase && SEARCHED.includes(i.column)));
  return { rows, empty, phases };
}

if (import.meta.main) {
  const map = readRunFile<{ grid: Grid; items: Item[] }>(process.env.INPUTS_MAP || fail("INPUTS_MAP is not set."));
  const guess: { viewpoint: string; items: unknown[] } = JSON.parse(process.env.INPUTS_GUESS || "null") ?? fail("INPUTS_GUESS is not set.");
  const viewpoint = (process.env.INPUTS_VIEWPOINT ?? "").trim() || fail("INPUTS_VIEWPOINT is not set or empty.");
  if (guess.viewpoint !== viewpoint) fail(`the guess was made by viewpoint "${guess.viewpoint}", not "${viewpoint}".`);
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify({ ...gaps(map.grid, map.items), guessed: guess.items }));
}
