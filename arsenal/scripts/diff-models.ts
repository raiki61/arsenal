// 世界の断面（INPUTS_WORLD のパスのファイル。形は place-items の頭のコメント）と、こちらの断面（INPUTS_OURS のパスのファイル。形は check-ours の頭のコメント）の差を、
// 対応を付ける役の答え（INPUTS_MATCHED の pairs と alone。base は世界の項目、held はこちらの項目）から、字と値で決める。
// 差の種類（オーナーの判断、issue #168）:
//   lacking: 世界の項目で、どのこちらの項目とも対応の無い物。読み方（reading）は世界の区分と行で決める。searched に、こちらの断面で探した語と、当たりの数を付ける。product は install_a_tool（道具を入れれば済む）、parts と own と unplaced は gap（欠けの候補。unplaced は、研究や批判のページだけが言い、誰が作るかを出どころが言わない物で、設計の前提を崩す知見と脅威がここから出るので、判定に渡す。オーナーの判断、2026-12-15。PR #200 の本文の検証 46）。分野の外の行（上と下の領域。地図の行の outside）の項目は、区分によらず shown（上と下の領域は、見せるだけで判定しない。オーナーの判断、issue #168）。項目の時期（phase）も付ける。
//   ours_only: こちらの項目で、対応の無い物。こちらの項目の根拠がどの一節かファイルにあったか（wheres）を付ける。searched に、世界の断面で代わりを探した語と、当たりの数を付ける。要るかは決めず、世界の代わりのやり方（あれば、その項目と抜き書き）、成り立つ条件、決め手の確かめ方を添えた問いにする。
//   maker: 対応のある組で、作り手の区分が違う物。世界が product で、こちらが own なら、reading を builds_what_a_product_offers（作り過ぎの候補）にする。どちらかが unplaced の組は、比べられないので入れない。
//   placed: 対応のある組の全部。こちらの項目が、世界の断面のどの項目と、どの行と区分に置かれたか（こちらの項目の根拠がどの一節かファイルにあったか wheres と、両方の区分を付ける）。区分の違う組を読むのは maker で、placed は読まずに地図の上の位置だけを並べる。
//   removed: 世界のつながり（A があると B の問題が無くなる）で、こちらが B に当たる項目を持ち、A に当たる項目を持たない物。世界は A で、こちらの B の問題を消している。
// 答えの形に合わない物は、直さずに invalid に訳を付けて返す（無い id、対応も問いも無いこちらの項目、対応があるのに問いのある項目、無い抜き書きの指し先、探した語の無い世界の項目、世界の断面に無い項目を指すつながり）。
// 返す物: path（差の全部を書いたファイル）と、同じ物（unstated、lacking、ours_only、placed、maker、removed、invalid）。
import { readRunFile, writeRunFile } from "./run-file";

type Excerpt = { id: string; url: string; excerpt: string };
type WorldItem = { id: string; row: string; name: string; phase: string; column: string; condition: string; excerpts: Excerpt[] };
type World = { rows: { id: string; name: string; outside?: boolean }[]; items: WorldItem[]; links: { id: string; from: string; to: string; relation: string; excerpts: Excerpt[] }[] };
type OursItem = { id: string; row: string; name: string; how: string; column: string; evidence?: { where: string; quote: string }[] };
type Ours = { rows: { id: string; name: string }[]; items: OursItem[]; unstated: { assumption: string; why: string }[] };
type Matched = {
  pairs: { held: string; base: string; why: string }[];
  alone: { held: string; alternative: string; sources: string[]; condition: string; check: string; searched: string[] }[];
  unpaired: { base: string; searched: string[] }[];
};
// 「無い」と言う所の跡: 探した語ごとに、相手の断面の項目の字（名前、条件、やり方、抜き書きか根拠の字。欄の名前や URL は入れない）に、大小を見ずに何回出るか。0 なら、その語では見つからなかった跡になる。
export const hits = (text: string, words: string[]) => words.map((term) => ({ term, hits: term.trim() === "" ? 0 : text.toLowerCase().split(term.trim().toLowerCase()).length - 1 }));
function fail(why: string): never {
  throw new Error(`diff-models: ${why}`);
}
const READ_LACK: Record<string, string> = { product: "install_a_tool", parts: "gap", own: "gap", unplaced: "gap" };
type Ctx = { w: Map<string, WorldItem>; o: Map<string, OursItem>; invalid: { id: string; why: string }[] };
const readMaker = (ours: string, world: string) => (world === "product" && ours === "own" ? "builds_what_a_product_offers" : "made_by_another");
const wheres = (o: OursItem) => [...new Set((o.evidence ?? []).map((e) => e.where))];
const rowName = (rows: { id: string; name: string }[], id: string) => rows.find((r) => r.id === id)?.name ?? id;
// 無い id を指す組は、訳を付けて invalid に入れ、残りを返す。
function validPairs(ctx: Ctx, matched: Matched) {
  return matched.pairs.filter((p) => {
    const bad = !ctx.o.has(p.held) ? `pair names no item of our cut (${p.held})` : !ctx.w.has(p.base) ? `pair names no item of the world's cut (${p.base})` : "";
    if (bad) ctx.invalid.push({ id: `${p.held}~${p.base}`, why: bad });
    return bad === "";
  });
}
// こちらにだけある項目ごとの問い。形に合わない物は、訳を付けて invalid に入れる。
function questions(ctx: Ctx, ours: Ours, matched: Matched, paired: Set<string>) {
  const excerpt = (ref: string) => {
    const [item, id] = ref.split("/");
    return ctx.w.get(item ?? "")?.excerpts.find((x) => x.id === id);
  };
  const misfit = (a: Matched["alone"][number]) =>
    !ctx.o.has(a.held)
      ? "alone names no item of our cut"
      : paired.has(a.held)
        ? "alone names an item that is in a pair"
        : a.alternative !== "" && !ctx.w.has(a.alternative)
          ? `alternative names no item of the world's cut (${a.alternative})`
          : "";
  const out = [];
  for (const a of matched.alone) {
    const why = misfit(a);
    if (why !== "") {
      ctx.invalid.push({ id: a.held, why });
      continue;
    }
    const item = ctx.o.get(a.held) as OursItem;
    for (const ref of a.sources.filter((r) => !excerpt(r))) ctx.invalid.push({ id: a.held, why: `source names no excerpt of the world's cut (${ref})` });
    const alternative = a.alternative === "" ? null : { world: a.alternative, name: ctx.w.get(a.alternative)?.name ?? "" };
    const sources = a.sources.flatMap((r) => excerpt(r) ?? []);
    out.push({
      ours: item.id,
      name: item.name,
      wheres: wheres(item),
      row: rowName(ours.rows, item.row),
      how: item.how,
      alternative,
      sources,
      condition: a.condition,
      check: a.check,
    });
  }
  return out;
}
export function diff(world: World, ours: Ours, matched: Matched) {
  const worldText = world.items.map((i) => [i.name, i.condition, ...i.excerpts.map((x) => x.excerpt)].join("\n")).join("\n");
  const oursText = ours.items.map((i) => [i.name, i.how, ...(i.evidence ?? []).map((e) => e.quote)].join("\n")).join("\n");
  const ctx: Ctx = { w: new Map(world.items.map((i) => [i.id, i])), o: new Map(ours.items.map((i) => [i.id, i])), invalid: [] };
  const pairs = validPairs(ctx, matched);
  const paired = new Set(pairs.map((p) => p.held));
  const worldPaired = new Set(pairs.map((p) => p.base));
  const outside = new Set(world.rows.filter((r) => r.outside === true).map((r) => r.id));
  const lacking = world.items
    .filter((i) => !worldPaired.has(i.id))
    .map((i) => {
      const words = matched.unpaired.find((u) => u.base === i.id)?.searched;
      if (!words || words.length === 0) ctx.invalid.push({ id: i.id, why: "an item of the world's cut in no pair has no words looked for in our cut" });
      const reading = outside.has(i.row) ? "shown" : (READ_LACK[i.column] ?? "shown");
      return { world: i.id, name: i.name, row: rowName(world.rows, i.row), phase: i.phase, column: i.column, reading, searched: hits(oursText, words ?? []) };
    });
  const oursOnly = questions(ctx, ours, matched, paired).map((q) => ({ ...q, searched: hits(worldText, matched.alone.find((a) => a.held === q.ours)?.searched ?? []) }));
  const asked = new Set(oursOnly.map((q) => q.ours));
  for (const i of ours.items) if (!paired.has(i.id) && !asked.has(i.id)) ctx.invalid.push({ id: i.id, why: "an item of our cut is in no pair and has no question" });
  const placed = pairs.map(({ held, base }) => {
    const [o, w] = [ctx.o.get(held) as OursItem, ctx.w.get(base) as WorldItem];
    return { ours: o.id, name: o.name, wheres: wheres(o), world: w.id, world_name: w.name, row: rowName(world.rows, w.row), phase: w.phase, ours_column: o.column, world_column: w.column };
  });
  const maker = placed
    .filter((m) => m.ours_column !== m.world_column && m.ours_column !== "unplaced" && m.world_column !== "unplaced")
    .map(({ ours, world, ours_column: oc, world_column: wc }) => ({ ours, world, ours_column: oc, world_column: wc, reading: readMaker(oc, wc) }));
  for (const l of world.links.filter((l) => !ctx.w.has(l.from) || !ctx.w.has(l.to))) ctx.invalid.push({ id: l.id, why: "a link of the world's cut names an item that is not in it" });
  const removed = world.links
    .filter((l) => l.relation === "removes_need" && ctx.w.has(l.from) && worldPaired.has(l.to) && !worldPaired.has(l.from))
    .flatMap((l) => pairs.filter((p) => p.base === l.to).map((p) => ({ ours: p.held, need: l.to, by: { world: l.from, name: ctx.w.get(l.from)?.name as string }, sources: l.excerpts })));
  return { unstated: ours.unstated, lacking, ours_only: oursOnly, placed, maker, removed, invalid: ctx.invalid };
}

if (import.meta.main) {
  const path = (name: string) => process.env[name] || fail(`${name} is not set.`);
  const matched: Matched = JSON.parse(process.env.INPUTS_MATCHED || "null") ?? fail("INPUTS_MATCHED is not set.");
  const result = diff(readRunFile<World>(path("INPUTS_WORLD")), readRunFile<Ours>(path("INPUTS_OURS")), matched);
  const out = writeRunFile("diff-models", "diff.json", result);
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ path: out, ...result }));
}
