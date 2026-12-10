// URL の本文を取り直し、照合の形（excerpt-text.ts の normalize）にして返す関数。Archon が script: で呼ぶ物ではない（共有の関数）。
// 転送は、網に出してよい URL（safeUrl）にだけ、5 回まで付いていく。ほかの転送は、3xx の答えのまま返す。5 回を超えたら、訳を付けて投げる。
// 本文は、頭の 2 MiB まで読んだら読むのをやめる（大きなページを丸ごと取らないため）。網に届かなければ、例外のまま投げる。
import { normalize, safeUrl } from "./excerpt-text";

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
