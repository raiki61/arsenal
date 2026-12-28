// 崩しにかける段の答え（INPUTS_CHALLENGED）を、地図（INPUTS_MAP のパスのファイル。形は place-items の頭のコメント）に当てる。
// 答えは、汎用品の区分の項目ごとに、次のどれかである。split: 使う側が決めて組む所を別の項目に割る（抜き書きが照合に残ったときだけ足す。残らなければ、何も変えず、invalid にも入れない）。narrow: 名前を狭める。lower: 製品がする事を言っていない抜き書き（drop の id）を外し、区分を決め直す。held: 崩れなかった。
// 答えは、探した語と一緒に、地図の challenges に入れる。
// 当てられない答えは、直さずに invalid に訳を付けて返す。
import { column, countSources, type Excerpt, gridOf, type Kept, keep, type Link, pruneLinks, type Row } from "./field-items";
import { pageText, recheck, type Status } from "./recheck-excerpts";
import { readRunFile, writeRunFile } from "./run-file";

type Challenge = { item: string; outcome: "split" | "narrow" | "lower" | "held"; name: string; part: { name: string; condition: string; excerpts: Excerpt[] }; drop: string[]; queries: string[] };
type Challenged = { challenges: Challenge[]; candidates: { url: string }[] };
type Map = { rows: Row[]; items: Kept[]; links?: Link[]; dropped: unknown[]; sources: { candidates: number } };
function fail(why: string): never {
  throw new Error(`split-items: ${why}`);
}
export const partOf = (c: Challenge) => ({ id: `${c.item}~`, row: "", name: c.part.name, phase: "any", condition: c.part.condition, excerpts: c.part.excerpts });
type Work = { rows: Row[]; items: Kept[]; dropped: unknown[]; urls: string[]; status: Record<string, Status> };
const OUTCOMES: Record<Challenge["outcome"], (w: Work, at: number, c: Challenge) => string | undefined> = {
  split: (w, at, c) => {
    const item = w.items[at] as Kept;
    const { kept } = keep(w.rows, [{ ...partOf(c), row: item.row }], w.status, w.urls);
    w.items.push(...kept);
    if (kept.length > 0 && c.name.trim() !== "") w.items[at] = { ...item, name: c.name };
    return undefined;
  },
  narrow: (w, at, c) => {
    if (c.name.trim() === "") return "narrow with no name";
    w.items[at] = { ...(w.items[at] as Kept), name: c.name };
    return undefined;
  },
  lower: (w, at, c) => {
    const item = w.items[at] as Kept;
    const left = item.excerpts.filter((x) => !c.drop.includes(x.id));
    if (left.length === item.excerpts.length) return "drop names no excerpt of the item";
    if (left.length > 0) w.items[at] = { ...item, excerpts: left, column: column(left.map((x) => x.kind)) };
    else {
      w.items.splice(at, 1);
      w.dropped.push({ id: item.id, name: item.name, reasons: [{ excerpt: "", state: "dropped", why: "every excerpt was found not to say the product does it" }] });
    }
    return undefined;
  },
  held: () => undefined,
};
export function split(map: Map, got: Challenged, status: Record<string, Status>) {
  const w: Work = { rows: map.rows, items: [...map.items], dropped: [...map.dropped], urls: got.candidates.map((c) => c.url), status };
  const invalid: { item: string; why: string }[] = [];
  for (const c of got.challenges) {
    const at = w.items.findIndex((i) => i.id === c.item);
    const item = w.items[at];
    const why = item?.column === "product" ? OUTCOMES[c.outcome](w, at, c) : item ? "not an item of the product column" : "names no item of the map";
    if (why !== undefined) invalid.push({ item: c.item, why });
  }
  const challenges = got.challenges.map(({ item, outcome, queries }) => ({ item, outcome, queries }));
  const pruned = pruneLinks(map.links ?? [], w.items);
  w.dropped.push(...pruned.dropped);
  return {
    map: { ...map, items: w.items, links: pruned.links, dropped: w.dropped, grid: gridOf(map.rows, w.items), sources: countSources(map.sources.candidates + w.urls.length, w.items), challenges },
    invalid,
  };
}

if (import.meta.main) {
  const map = readRunFile<Map>(process.env.INPUTS_MAP || fail("INPUTS_MAP is not set."));
  const got: Challenged = JSON.parse(process.env.INPUTS_CHALLENGED || "null") ?? fail("INPUTS_CHALLENGED is not set.");
  const status = await recheck(got.challenges.filter((c) => c.outcome === "split").map(partOf), pageText);
  const { map: after, invalid } = split(map, got, status);
  const path = writeRunFile("split-items", "map.json", after);
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify({ path, invalid }));
}
