// 実行の再生のページの、画面の要素を作る所と取る所。ブラウザの中で動く。ページの部品（図、一覧、会話の列、時間の線）が、どれも引く。
// 外す条件: replay.ts の頭と同じ。

export const make = (tag: string, cls = "", text?: string) => {
  const n = document.createElement(tag);
  if (cls !== "") n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};
// 無ければ、殻（index.html）とずれているので、その名前で止める
export const need = <T extends Element>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (found === null) throw new Error(`replay: ${selector} is missing`);
  return found;
};
