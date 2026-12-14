// こちらの断面（INPUTS_OURS。観点、行、項目と根拠、書かれていなかった前提）の根拠を、字で確かめ、区分を付ける。
// 根拠の字は、where が subject なら、こちらの物として渡された文（INPUTS_SUBJECT）に、ほかならリポジトリの根からのそのファイルに、空白を詰めて字のまま在るかを見る。無い根拠は落とし、根拠が 1 つも残らない項目と、無い行を指す項目は、訳を付けて外す。
// 区分（column）は、世界の断面と同じ 4 つで、残った根拠の種類から、世界の断面と同じ順（汎用品、部品、自前）で決める（uses_product は product、assembles_parts は parts、builds_own は own、unsaid だけなら unplaced）。
// 観点の名前（INPUTS_VIEWPOINT）が、役の使った観点と違えば、組まずに失敗する。
// 返す物: path（こちらの断面のファイル。viewpoint、rows、items〔残った根拠と column 付き〕、dropped、unstated）、ask（書かれていなかった前提があれば yes、無ければ no）、question（人に見せる問いの文。前提が無ければ空）。
// ask を真偽でなく yes と no の字にする訳: ワークフローの when: が、出力の値を字として比べるため。
import { readFileSync, realpathSync } from "node:fs";
import { resolve, sep } from "node:path";
import { column } from "./field-items";
import { writeRunFile } from "./run-file";
import { repoRoot } from "./tree-hash";

type Evidence = { where: string; quote: string; kind: "uses_product" | "assembles_parts" | "builds_own" | "unsaid" };
type Item = { id: string; row: string; name: string; how: string; evidence: Evidence[] };
type Ours = { viewpoint: string; rows: { id: string; name: string }[]; items: Item[]; unstated: { assumption: string; why: string }[] };
// 根拠の種類を、世界の断面の出どころの種類に読み替えて、同じ区分の決め方（place-items の column）を通す。unsaid は、誰が作るかを言わない種類（research）に当てる。
const KIND = { uses_product: "feature", assembles_parts: "parts", builds_own: "practice", unsaid: "research" } as const;
function fail(why: string): never {
  throw new Error(`check-ours: ${why}`);
}
const squash = (text: string) => text.replace(/\s+/g, " ").trim();
export function check(ours: Ours, subject: string, file: (path: string) => string | undefined) {
  const rows = new Set(ours.rows.map((r) => r.id));
  if (rows.size < ours.rows.length || new Set(ours.items.map((i) => i.id)).size < ours.items.length) fail("two rows or two items have the same id.");
  const found = (e: Evidence) => {
    const text = e.where === "subject" ? subject : file(e.where);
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
  const ask = ours.unstated.length > 0 ? "yes" : "no";
  const question = ours.unstated.map((u, i) => `${i + 1}. ${u.assumption} (${u.why})`).join("\n");
  return { cut: { viewpoint: ours.viewpoint, rows: ours.rows, items, dropped, unstated: ours.unstated }, ask, question };
}

if (import.meta.main) {
  const ours: Ours = JSON.parse(process.env.INPUTS_OURS || "null") ?? fail("INPUTS_OURS is not set.");
  const viewpoint = (process.env.INPUTS_VIEWPOINT ?? "").trim() || fail("INPUTS_VIEWPOINT is not set or empty.");
  if (ours.viewpoint !== viewpoint) fail(`our cut was built by viewpoint "${ours.viewpoint}", not "${viewpoint}".`);
  const root = repoRoot();
  // リポジトリの外を指すパスは、根拠として読まない。.. とシンボリックリンクを解いた本当の場所で、リポジトリの根の下かを見る（CWE-22 の形）。
  const real = realpathSync(root);
  const file = (path: string) => {
    try {
      const at = realpathSync(resolve(root, path));
      return at.startsWith(real + sep) ? readFileSync(at, "utf8") : undefined;
    } catch {
      return undefined;
    }
  };
  const { cut, ask, question } = check(ours, process.env.INPUTS_SUBJECT ?? "", file);
  const path = writeRunFile("check-ours", "ours.json", cut);
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ path, ask, question }));
}
