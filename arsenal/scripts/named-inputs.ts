// 名前の並び（INPUTS_NAMES。JSON の字。名前は英小文字とハイフン）が指す AI の出力（INPUTS_<名前>。JSON の字）を読む関数。Archon が script: で呼ぶ物ではない。
// 1 つの対応表にまとめずに分けて受け取るのは、環境変数 1 つの上限（検証 36）を、出力の合計が超えるため。
// 並びに無い名前の出力が来たら、失敗させる（AI が見た物を、黙って落とさないため）。名前だけで見分けないのは、Archon が、ワークフローの入力も INPUTS_ で始まる名前で渡すため（Archon の文書 reference/workflow-language.md）。
export function namedInputs<T>(who: string, isOutput: (value: unknown) => value is T): [string, T][] {
  const names: string[] = JSON.parse(process.env.INPUTS_NAMES || "[]");
  if (names.length === 0) throw new Error(`${who}: INPUTS_NAMES is not set or empty.`);
  const keyOf = (name: string) => `INPUTS_${name.toUpperCase().replaceAll("-", "_")}`;
  const listed = new Set(names.map(keyOf));
  const looksLikeOutput = (text = "") => {
    try {
      return isOutput(JSON.parse(text));
    } catch {
      return false; // JSON の字でない値は、AI の出力ではない
    }
  };
  const unlisted = Object.keys(process.env).filter((key) => key.startsWith("INPUTS_") && !listed.has(key) && looksLikeOutput(process.env[key]));
  if (unlisted.length > 0) throw new Error(`${who}: outputs whose names are not in INPUTS_NAMES: ${unlisted.join(", ")}.`);
  return names.map((name) => {
    const key = keyOf(name);
    const text = process.env[key];
    if (!text) throw new Error(`${who}: ${key} is not set.`);
    const value: unknown = JSON.parse(text);
    if (!isOutput(value)) throw new Error(`${who}: ${key} does not have the lists it should have.`);
    return [name, value];
  });
}
