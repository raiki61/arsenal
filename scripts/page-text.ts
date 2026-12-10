// URL の本文を取り直し、照合の形（excerpt-text.ts の normalize）にして返す関数。抜き書きを取り直して照合するスクリプトが読み込む、共有の物である。Archon が script: で呼ぶ物ではない。
// 転送は、網に出してよい URL（safeUrl）にだけ、5 回まで付いていく。ほかの転送は、3xx の答えのまま返す。本文は頭の 2 MiB まで読む。網に届かなければ、例外のまま投げる。
import { normalize, safeUrl } from "./excerpt-text";

const HEADERS = { "User-Agent": "excerpt-recheck/1", Accept: "text/html, text/plain;q=0.9, */*;q=0.5" };
export async function pageText(url: string): Promise<{ code: number; body: string }> {
  let next = url;
  for (let hop = 0; hop < 5; hop++) {
    const res = await fetch(next, { redirect: "manual", headers: HEADERS, signal: AbortSignal.timeout(30000) });
    const location = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    const to = location ? new URL(location, next).toString() : "";
    if (to === "" || !safeUrl(to)) return { code: res.status, body: normalize(new TextDecoder().decode(new Uint8Array(await res.arrayBuffer()).slice(0, 2 * 1024 * 1024))) };
    next = to;
  }
  return { code: 310, body: "" };
}
