// 抜き書きの照合に使う関数。Archon が script: で呼ぶ物ではない（共有の関数）。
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
