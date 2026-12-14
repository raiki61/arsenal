// 分野の地図（INPUTS_MAP のパスのファイル。形は place-items の頭のコメント）の空いた所と、知識だけの見立て（INPUTS_GUESS の viewpoint と items）を、狙って探す段に渡す形にする。
// 空いた所は、行と区分（product、parts、own。unplaced は誰が作るかを言わない区分なので数えない）の組のうち、項目が 1 つも無い物である。
// 時期で切ったときの空いた所も返す: 時期（開発中、リリース前、本番、改善）のうち、誰かが作ると言える区分（product、parts、own）の項目が 1 つも無い時期である（「どれでも」の時期は数えない）。
//   地図は行で切って作るので、行ごとに項目があっても、ある時期の物が丸ごと無いことがある（issue #168 の、リリースの前に止める判定が出なかった形）。区分ごとには分けない（時期と区分の組で数えると、狙って探す所が 12 に増える）。
// 見立てのどれが地図に無いかは、名前の意味で決まるので、ここでは決めず、地図にある項目の名前と、見立ての全部を並べて渡す（探す段が見比べる）。
// 見立ての観点の名前が、渡した名前（INPUTS_VIEWPOINT）と違えば、失敗する。
// 返す物: rows（行ごとに、区分ごとの項目の名前）、empty（空いた所の、行の id と名前と区分）、phases（項目の無い時期の名前）、guessed（見立ての項目の全部）。どれも実行の入力の大きさによらず、観点と分野で決まる大きさに収まる。
import type { Column } from "./field-items";
import { readRunFile } from "./run-file";

type Grid = { row: string; name: string; cells: Record<Column, { id: string; name: string }[]> }[];
function fail(why: string): never {
  throw new Error(`find-gaps: ${why}`);
}
const SEARCHED: Column[] = ["product", "parts", "own"];
const PHASES = ["development", "pre_release", "production", "improvement"];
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
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ ...gaps(map.grid, map.items), guessed: guess.items }));
}
