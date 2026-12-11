// 探す役が返した抜き書き（INPUTS_FOUND の classes[].excerpts）を、同じ URL から機械が取り直した本文で照合し、抜き書きごとの状態（kept、dropped、unchecked と訳）を返す。
// AI の取得の道具は本文を要約して返すので、AI が見た字は原文の記録にならない。照合は、ここで取り直した本文だけで行う（取り直しは pageText、照合の形は normalize）。
// 落とす物: 網に出してよい URL でない、20 字より短い、答えが 2xx でない、正規化した本文に字のまま無い。種類ごとに 6 つを超えた物は照合しない。同じ URL（# と末尾の / の違いは同じ）は 1 度だけ取る。
// 取り直しが 1 つもページに届かなければ（網に出られない実行）、取れなかった物を落とさずに、照合していない（unchecked）にし、offline を立てる。
// safeUrl: 網に出してよい URL か。https で、host が点を持つ名（IP の字、localhost、点の無い社内の名は不可）で、利用者名と合言葉を持たない物だけ。名前を引いた先の IP は確かめないので、社内の網の名前を名指された URL は止めない。
// normalize: 本文と抜き書きを、比べる形にする。HTML の札（script、style、noscript、注釈は中身ごと）を外し、文字の参照を戻し、NFKC にそろえ、飾りの引用符と線をそろえ、
//   Markdown のリンクの形と飾りの字を外し、空白を詰め、小文字にする。取得の道具が見せた字と、取り直した本文の書き方の違いで、字のままの抜き書きを落とさないため。
export function safeUrl(url: string): boolean {
  try {
    const u = new URL(url.trim());
    const host = u.hostname.toLowerCase().replace(/\.$/, "");
    return u.protocol === "https:" && !u.username && !u.password && host.includes(".") && !host.endsWith(".localhost") && !/^[\d.]+$|^\[|^0x/i.test(host);
  } catch {
    return false;
  }
}
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”" };
const entity = (_: string, name: string) => {
  const code = name.startsWith("#x") ? Number.parseInt(name.slice(2), 16) : name.startsWith("#") ? Number(name.slice(1)) : Number.NaN;
  return Number.isNaN(code) ? (ENTITIES[name.toLowerCase()] ?? `&${name};`) : String.fromCodePoint(code);
};
const QUOTES: [RegExp, string][] = [
  [/[‘’‚‛]/g, "'"],
  [/[“”„‟]/g, '"'],
  [/[–—―‐]/g, "-"],
  [/…/g, "..."],
];
export function normalize(text: string): string {
  let out = text.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>|<!--[\s\S]*?-->/gi, " ").replace(/<[^>]+>/g, " ");
  out = out.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, entity).normalize("NFKC");
  for (const [from, to] of QUOTES) out = out.replace(from, to);
  out = out.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*`#>|]/g, " ");
  return out.replace(/\s+/g, " ").trim().toLowerCase();
}
// pageText: 転送は、網に出してよい URL（safeUrl）にだけ、5 回まで付いていく。ほかの転送は、3xx の答えのまま返す。5 回を超えたら、訳を付けて投げる。
//   本文は、頭の 2 MiB まで読んだら読むのをやめる（大きなページを丸ごと取らないため）。網に届かなければ、例外のまま投げる。
const HEADERS = { "User-Agent": "excerpt-recheck/1", Accept: "text/html, text/plain;q=0.9, */*;q=0.5" };
const CAP = 2 * 1024 * 1024;
async function head(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  const parts: Uint8Array[] = [];
  for (let size = 0; reader && size < CAP; ) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
  }
  await reader?.cancel();
  return new TextDecoder().decode(Buffer.concat(parts).subarray(0, CAP));
}
export async function pageText(url: string): Promise<{ code: number; body: string }> {
  let next = url;
  for (let hop = 0; hop <= 5; hop++) {
    const res = await fetch(next, { redirect: "manual", headers: HEADERS, signal: AbortSignal.timeout(30000) });
    const location = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    const to = location ? new URL(location, next).toString() : "";
    if (to === "" || !safeUrl(to)) return { code: res.status, body: normalize(await head(res)) };
    next = to;
  }
  throw new Error("more than 5 redirects");
}
type Excerpt = { id: string; url: string; excerpt: string };
function fail(why: string): never {
  throw new Error(`recheck-excerpts: ${why}`);
}

if (import.meta.main) {
  const found: { classes: { id: string; excerpts: Excerpt[] }[] } = JSON.parse(process.env.INPUTS_FOUND || "null") ?? fail("INPUTS_FOUND is not set.");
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
}
