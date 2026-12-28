// JSON や YAML から読んだ値を扱う、小さな関数。ファイルも外部のパッケージも読まないので、ページの中（ブラウザ）でも動く。
// 外す条件: これを読む物が無くなったとき。

export const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
export function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
