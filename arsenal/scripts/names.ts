// 文から名前を拾う関数。Archon が script: で呼ぶ物ではない（共有の関数）。
// 識別子の形: 3 字以上で文字を含み、_ . / - か数字を含むか、小文字の後に大文字が続く語。/ を含む語は、段ごとの識別子の形の物と、最後の段（3 字以上）も足す。バッククォートで囲んだ 2 字以上の字も足す。
// それ以外の普通の語（作業の名、略語）は数えない。問題の言葉を奪わないため。パスの最後の段は、ファイルやフォルダの名なので、普通の語の形でも足す。
const shaped = (word: string) => word.length >= 3 && /[A-Za-z]/.test(word) && (/[_./\-0-9]/.test(word) || /[a-z][A-Z]/.test(word));
function wordNames(raw: string): string[] {
  const word = (raw.replace(/[.\-/]+$/, "").split(":")[0] as string) ?? "";
  const parts = word.includes("/") ? word.split("/").filter(Boolean) : [];
  const last = parts.at(-1);
  return [word, ...parts].filter(shaped).concat(last !== undefined && last.length >= 3 ? [last] : []);
}
export function identifiers(text: string): Set<string> {
  const out = new Set((text.match(/[A-Za-z0-9_.][A-Za-z0-9_./-]*/g) ?? []).flatMap(wordNames));
  for (const [, ticked] of text.matchAll(/`([^`\n]{2,})`/g)) if (ticked?.trim()) out.add(ticked.trim());
  return out;
}
// 手段の語: 手段の文のうち、識別子の形の英数の語（kind: id）と、漢字かカタカナが 4 字以上続く並び（kind: ja）。同じ語は 1 つにする。
export type MeansWord = { word: string; kind: "id" | "ja" };
export function meansWords(means: string[]): MeansWord[] {
  const ids = means.flatMap((m) => (m.match(/[A-Za-z0-9][\w./-]*/g) ?? []).map((w) => w.replace(/[./-]+$/, "")).filter(shaped));
  const ja = means.flatMap((m) => m.match(/[\p{Script=Han}\p{Script=Katakana}ー]{4,}/gu) ?? []);
  const all = [...ids.map((word) => ({ word, kind: "id" as const })), ...ja.map((word) => ({ word, kind: "ja" as const }))];
  return all.filter((w, i) => all.findIndex((x) => x.word === w.word) === i);
}
// 字を、正規表現の中で字のまま一致させる形にする。
export const literal = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// text に現れる名前（語の切れ目で、大小を問わない）。名前の順に並べる。
export const namesIn = (text: string, names: Iterable<string>): string[] => [...names].filter((name) => new RegExp(`(?<![A-Za-z0-9_])${literal(name)}(?![A-Za-z0-9_])`, "i").test(text)).sort();
// text に含まれる手段の語（部分の一致で、大小を問わない）。
export const meansIn = (text: string, words: MeansWord[]): MeansWord[] => words.filter(({ word }) => text.toLowerCase().includes(word.toLowerCase()));
