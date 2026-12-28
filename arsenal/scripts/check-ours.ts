// こちらの断面（INPUTS_OURS）の根拠を、字で確かめ、区分（column）を付ける。
// 根拠の where は、渡された一節（INPUTS_SUBJECT）のどれかの where でなければ、無い根拠にする。残った根拠の where が、項目がどの一節から組まれたかを言い、後で、変更の仕組みの行に結ぶのに使うため。
// 区分は、世界の断面と同じ 4 つを、同じ決め方（field-items の column）で決める。
// 返す物: path（こちらの断面のファイル。viewpoint、rows、items〔残った根拠と column 付き〕、dropped、unstated）。
import { column } from "./field-items";
import { writeRunFile } from "./run-file";

type Evidence = { where: string; quote: string; kind: "uses_product" | "assembles_parts" | "builds_own" | "unsaid" };
type Item = { id: string; row: string; name: string; how: string; evidence: Evidence[] };
type Ours = { viewpoint: string; rows: { id: string; name: string }[]; items: Item[]; unstated: { assumption: string; why: string }[] };
// 世界の断面と同じ区分の決め方を通すための読み替え。unsaid は、誰が作るかを言わない種類（research）に当てる。
const KIND = { uses_product: "feature", assembles_parts: "parts", builds_own: "practice", unsaid: "research" } as const;
function fail(why: string): never {
  throw new Error(`check-ours: ${why}`);
}
export const squash = (text: string) => text.replace(/\s+/g, " ").trim();
export function check(ours: Ours, passages: { where: string; text: string }[]) {
  const rows = new Set(ours.rows.map((r) => r.id));
  if (rows.size < ours.rows.length || new Set(ours.items.map((i) => i.id)).size < ours.items.length) fail("two rows or two items have the same id.");
  const found = (e: Evidence) => {
    const text = passages.find((p) => p.where === e.where)?.text;
    return text !== undefined && e.quote.trim() !== "" && squash(text).includes(squash(e.quote));
  };
  const items = [];
  const dropped = [];
  for (const item of ours.items) {
    const left = item.evidence.filter(found);
    if (!rows.has(item.row)) dropped.push({ id: item.id, name: item.name, why: `names no row (${item.row})` });
    else if (left.length === 0) dropped.push({ id: item.id, name: item.name, why: "no evidence is found word for word where it says" });
    else items.push({ ...item, evidence: left, column: column(left.map((e) => KIND[e.kind])) });
  }
  return { viewpoint: ours.viewpoint, rows: ours.rows, items, dropped, unstated: ours.unstated };
}

if (import.meta.main) {
  const ours: Ours = JSON.parse(process.env.INPUTS_OURS || "null") ?? fail("INPUTS_OURS is not set.");
  const viewpoint = (process.env.INPUTS_VIEWPOINT ?? "").trim() || fail("INPUTS_VIEWPOINT is not set or empty.");
  if (ours.viewpoint !== viewpoint) fail(`our cut was built by viewpoint "${ours.viewpoint}", not "${viewpoint}".`);
  const cut = check(ours, JSON.parse(process.env.INPUTS_SUBJECT || "null") ?? fail("INPUTS_SUBJECT is not set."));
  const path = writeRunFile("check-ours", "ours.json", cut);
  // process.exit を呼ばない（訳は run-file.ts の頭）
  process.stdout.write(JSON.stringify({ path }));
}
