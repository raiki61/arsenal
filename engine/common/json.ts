// JSON や YAML から読んだ値を扱う、小さな関数。ファイルも外部のパッケージも読まないので、ページの中（ブラウザ）でも動く。
// 入れた日: 2026-12-11（再生と検査の 2 か所にあった同じ述語を、ここにまとめた）
// 外す条件: これを読む物が無くなったとき。

// 値が、キーと値の組（物）か。null と並びは、物に数えない
export const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
// JSON として読めれば、読んだ値。読めなければ undefined
export function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
