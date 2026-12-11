// 探す役が返した抜き書き（INPUTS_FOUND の classes[].excerpts）を、同じ URL から機械が取り直した本文で照合し、抜き書きごとの状態（kept、dropped、unchecked と訳）を返す。
// AI の取得の道具は本文を要約して返すので、AI が見た字は原文の記録にならない。照合は、ここで取り直した本文だけで行う（取り直しは page-text.ts、照合の形は excerpt-text.ts）。
// 落とす物: 網に出してよい URL でない、20 字より短い、答えが 2xx でない、正規化した本文に字のまま無い。種類ごとに 6 つを超えた物は照合しない。同じ URL（# と末尾の / の違いは同じ）は 1 度だけ取る。
// 取り直しが 1 つもページに届かなければ（網に出られない実行）、取れなかった物を落とさずに、照合していない（unchecked）にし、offline を立てる。
import { normalize, safeUrl } from "./excerpt-text";
import { pageText } from "./page-text";

type Excerpt = { id: string; url: string; excerpt: string };
const found: { classes: { id: string; excerpts: Excerpt[] }[] } = JSON.parse(process.env.INPUTS_FOUND || "null") ?? fail("INPUTS_FOUND is not set.");
function fail(why: string): never {
  throw new Error(`recheck-excerpts: ${why}`);
}
const pages = new Map<string, Promise<{ code: number; body: string } | string>>();
const UNSEEN = "the excerpt is not in the text the script fetched (a paraphrase, or text the script cannot see, such as a page drawn by its own scripts or a PDF)";
const again = (e: unknown) => `cannot fetch it again (${String(e).slice(0, 200)})`;
const page = (url: string) => {
  const key = url.trim().replace(/#.*$/, "").replace(/\/$/, "");
  if (!pages.has(key)) pages.set(key, pageText(url).catch(again));
  return pages.get(key) as Promise<{ code: number; body: string } | string>;
};
async function check(x: Excerpt): Promise<{ why: string; unreached?: boolean }> {
  if (normalize(x.excerpt).length < 20) return { why: "the excerpt is shorter than 20 characters once markup and spacing are taken out" };
  if (!safeUrl(x.url)) return { why: "not a URL the machine may fetch (https on a public host name only)" };
  const got = await page(x.url);
  if (typeof got === "string") return { why: got, unreached: true };
  if (got.code < 200 || got.code >= 300) return { why: `the fetch answered ${got.code}` };
  return { why: got.body.includes(normalize(x.excerpt)) ? "" : UNSEEN };
}
for (const c of found.classes) if (new Set(c.excerpts.map((x) => x.id)).size < c.excerpts.length) fail(`class ${c.id} has two excerpts with the same id, so a source cannot be told apart.`);
const items = found.classes.flatMap((c) => c.excerpts.map((x, i) => ({ key: `${c.id}/${x.id}`, got: i < 6 ? check(x) : null })));
const results = await Promise.all(items.map(async ({ key, got }) => ({ key, got: got && (await got) })));
const settled = await Promise.all(pages.values());
const offline = settled.length > 0 && settled.every((got) => typeof got === "string");
function state(got: { why: string; unreached?: boolean } | null) {
  if (got === null) return { state: "unchecked", why: "over the cap of 6 excerpts" };
  if (got.why === "") return { state: "kept", why: "" };
  return { state: got.unreached && offline ? "unchecked" : "dropped", why: got.why };
}
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ status: Object.fromEntries(results.map((r) => [r.key, state(r.got)])), offline }));
