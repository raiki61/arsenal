// 崩しにかける段の答え（INPUTS_CHALLENGED の challenges と candidates）を、今の地図（INPUTS_MAP のパスのファイル。形は place-items の頭のコメント）に当てる。
// 答えは、汎用品の区分の項目ごとに、次のどれかである。split: 使う側が決めて組む所を別の項目に割る（その項目の抜き書きを取り直して照合し、残れば足し、元の項目は name があれば名前を替える）。
//   narrow: 名前を狭める。lower: 製品がする事を言っていない抜き書き（drop の id）を外し、区分を決め直す（抜き書きが残らなければ項目を外す）。held: 崩れなかった。
// 崩れた数（collapsed）は、split で足した項目が取り直しで残った答えの数、名前を替えた narrow の数、抜き書きを 1 つ以上外した lower の数の和。前の回（INPUTS_PREV。最初の回は空）と、この回の両方が 0 の回なら done にする（取り込んだ考えの元は、オーナーの調べものの手順の、新しく崩れる点が 2 回続けて 0 で止める形。issue #168）。
//   0 の回は、崩れた数が 0 で、当てられなかった答え（invalid）も無い回である。当てられなかった答えは、崩れたかが分からないので、崩れなかったに数えない（数えると、崩れる項目が残っていても回を早く止める。issue #195）。
// 項目を外したら、両端の項目が残っていないつながりも、共有の field-items の pruneLinks で外す。地図に無い項目や汎用品でない項目への答え、名前の無い narrow、drop がその項目の抜き書きの id に 1 つも合わない lower は、当てずに invalid に訳を付けて返す。答えは、探した語と一緒に、地図の challenges に足す。
// 返す物: path（この回の後の地図のファイル）、done、collapsed、round、invalid。
import { column, countSources, type Excerpt, gridOf, type Kept, keep, type Link, pruneLinks, type Row } from "./field-items";
import { pageText, recheck, type Status } from "./recheck-excerpts";
import { readRunFile, writeRunFile } from "./run-file";

type Challenge = { item: string; outcome: "split" | "narrow" | "lower" | "held"; name: string; part: { name: string; condition: string; excerpts: Excerpt[] }; drop: string[]; queries: string[] };
type Challenged = { challenges: Challenge[]; candidates: { url: string }[] };
type Map = { rows: Row[]; items: Kept[]; links?: Link[]; dropped: unknown[]; sources: { candidates: number }; challenges?: unknown[] };
function fail(why: string): never {
  throw new Error(`split-items: ${why}`);
}
export const partOf = (c: Challenge, round: number) => ({ id: `${c.item}~${round}`, row: "", name: c.part.name, phase: "any", condition: c.part.condition, excerpts: c.part.excerpts });
type Work = { rows: Row[]; items: Kept[]; dropped: unknown[]; urls: string[]; status: Record<string, Status>; round: number };
// 答え 1 つを当て、崩れたら true、崩れなければ false、当てられなければ訳を返す。
const OUTCOMES: Record<Challenge["outcome"], (w: Work, at: number, c: Challenge) => boolean | string> = {
  split: (w, at, c) => {
    const item = w.items[at] as Kept;
    const { kept } = keep(w.rows, [{ ...partOf(c, w.round), row: item.row }], w.status, w.urls);
    if (kept.length === 0) return false;
    w.items.push(...kept);
    if (c.name.trim() !== "") w.items[at] = { ...item, name: c.name };
    return true;
  },
  narrow: (w, at, c) => {
    if (c.name.trim() === "") return "narrow with no name";
    const item = w.items[at] as Kept;
    // 名前が変わらない narrow は、地図が変わらないので崩れたに数えない（頭のコメントの「名前を替えた narrow」）。
    if (c.name.trim() === item.name.trim()) return false;
    w.items[at] = { ...item, name: c.name };
    return true;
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
    return true;
  },
  held: () => false,
};
type Round = { collapsed?: number; invalid?: unknown[]; round?: number };
const zero = (r: Round | null) => r?.collapsed === 0 && r.invalid?.length === 0;
export function split(map: Map, got: Challenged, status: Record<string, Status>, round: number, prev: Round | null = null) {
  const w: Work = { rows: map.rows, items: [...map.items], dropped: [...map.dropped], urls: got.candidates.map((c) => c.url), status, round };
  const invalid: { item: string; why: string }[] = [];
  let collapsed = 0;
  for (const c of got.challenges) {
    const at = w.items.findIndex((i) => i.id === c.item);
    const item = w.items[at];
    const r = item?.column === "product" ? OUTCOMES[c.outcome](w, at, c) : item ? "not an item of the product column" : "names no item of the map";
    if (typeof r === "string") invalid.push({ item: c.item, why: r });
    else if (r) collapsed++;
  }
  const challenges = [...(map.challenges ?? []), ...got.challenges.map((c) => ({ round, item: c.item, outcome: c.outcome, queries: c.queries }))];
  const pruned = pruneLinks(map.links ?? [], w.items);
  w.dropped.push(...pruned.dropped);
  return {
    map: { ...map, items: w.items, links: pruned.links, dropped: w.dropped, grid: gridOf(map.rows, w.items), sources: countSources(map.sources.candidates + w.urls.length, w.items), challenges },
    collapsed,
    invalid,
    done: zero({ collapsed, invalid }) && zero(prev),
  };
}

if (import.meta.main) {
  const map = readRunFile<Map>(process.env.INPUTS_MAP || fail("INPUTS_MAP is not set."));
  const got: Challenged = JSON.parse(process.env.INPUTS_CHALLENGED || "null") ?? fail("INPUTS_CHALLENGED is not set.");
  const prev: Round | null = JSON.parse(process.env.INPUTS_PREV || "null");
  const round = (prev?.round ?? 0) + 1;
  const parts = got.challenges.filter((c) => c.outcome === "split").map((c) => partOf(c, round));
  const status = await recheck(parts, pageText);
  const { map: after, collapsed, invalid, done } = split(map, got, status, round, prev);
  const path = writeRunFile("split-items", `map-${round}.json`, after);
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ path, done, collapsed, round, invalid }));
}
