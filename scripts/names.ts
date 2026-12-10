// 文から名前を拾う関数。仕組みの行から対象の名前の候補を拾うスクリプトと、言い直しに名前が残っていないかを照合するスクリプトが読み込む、共有の物である。Archon が script: で呼ぶ物ではない。
// 識別子の形: 3 字以上で文字を含み、_ . / - か数字を含むか、小文字の後に大文字が続く語。/ を含む語は、段ごとの識別子の形の物と、最後の段（3 字以上）も足す。バッククォートで囲んだ 2 字以上の字も足す。
// 普通の語（作業の名、略語、フォルダの名）は数えない。問題の言葉を奪わないため。
const shaped = (word: string) => word.length >= 3 && /[A-Za-z]/.test(word) && (/[_./\-0-9]/.test(word) || /[a-z][A-Z]/.test(word));
export function identifiers(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of text.match(/[A-Za-z0-9_.][A-Za-z0-9_./-]*/g) ?? []) {
    const word = (raw.replace(/[.\-/]+$/, "").split(":")[0] as string) ?? "";
    if (shaped(word)) out.add(word);
    const parts = word.includes("/") ? word.split("/").filter(Boolean) : [];
    for (const part of parts) if (shaped(part)) out.add(part);
    const last = parts.at(-1);
    if (last !== undefined && last.length >= 3) out.add(last);
  }
  for (const [, ticked] of text.matchAll(/`([^`\n]{2,})`/g)) if (ticked?.trim()) out.add(ticked.trim());
  return out;
}
// 手段の語: 手段の文のうち、識別子の形の英数の語と、漢字かカタカナが 4 字以上続く並び。
export const meansWords = (means: string[]): string[] => [
  ...new Set(
    means.flatMap((m) => [
      ...(m.match(/[A-Za-z0-9][\w./-]*/g) ?? []).map((w) => w.replace(/[./-]+$/, "")).filter((w) => w.length >= 3 && (/[-_\d/.]/.test(w) || /[a-z][A-Z]/.test(w))),
      ...(m.match(/[\p{Script=Han}\p{Script=Katakana}ー]{4,}/gu) ?? []),
    ]),
  ),
];
// 字を、正規表現の中で字のまま一致させる形にする。
export const literal = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// text に現れる名前（語の切れ目で、大小を問わない）。名前の順に並べる。
export const namesIn = (text: string, names: Iterable<string>): string[] => [...names].filter((name) => new RegExp(`(?<![A-Za-z0-9_])${literal(name)}(?![A-Za-z0-9_])`, "i").test(text)).sort();
// text に含まれる手段の語（部分の一致で、大小を問わない）。
export const meansIn = (text: string, words: string[]): string[] => words.filter((word) => text.toLowerCase().includes(word.toLowerCase()));
