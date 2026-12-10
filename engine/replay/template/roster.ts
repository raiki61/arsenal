// 実行の再生のページの、ステップの一覧（左の欄の、図の下）。ステップごとに 1 行: 状態の点、名前、最後の出来事、状態の字。ブラウザの中で動く。
// 行を押すか、キーボードで選ぶ（Tab で移り、Enter か Space）と、そのステップを選ぶ。行の上にマウスが乗ると、図の箱も光らせる（使う側が決める）。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import { make } from "./message";
import type { Played } from "./player";
import { keepPairs } from "./words";

// 行 1 つに出す物。sel は見せているステップ、hov はマウスが乗ったステップ。state は状態の字（待っている間は出さない）
export type RowLook = { mode: Played["mode"]; kind: Played["kind"]; line: string; state: string; sel: boolean; hov: boolean };

// 一覧を el に置く。pick は、行を選んだときに呼ぶ（byMouse は、マウスで押したか）。hover は、行にマウスが乗ったときと離れたときに呼ぶ
export function roster(el: HTMLElement, ids: string[], on: { pick: (id: string, byMouse: boolean) => void; hover: (id: string | null) => void }) {
  const rows = new Map(
    ids.map((id) => {
      const row = make("div", "row wait");
      row.tabIndex = 0;
      row.setAttribute("role", "button");
      row.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          on.pick(id, false);
        }
      });
      // 名前は切らずに折り返す。全部の名前は、説明（title）にも置く
      const name = make("span", "nm", id);
      name.title = id;
      const [last, st] = [make("span", "last"), make("span", "st")];
      row.append(make("span", "dot"), name, last, st);
      row.onclick = (e) => on.pick(id, e.detail > 0);
      row.onmouseenter = () => on.hover(id);
      row.onmouseleave = () => on.hover(null);
      el.append(row);
      return [id, { row, last, st }];
    }),
  );
  return {
    // 行に状態を当てる
    draw(id: string, look: RowLook) {
      const r = rows.get(id);
      if (r === undefined) return;
      r.row.className = `row ${look.mode} ${look.kind}${look.sel ? " sel" : ""}${look.hov ? " hov" : ""}`;
      r.last.textContent = look.mode === "wait" ? "" : keepPairs(look.line);
      r.st.textContent = look.mode === "wait" ? "" : look.state;
    },
    // 行の高さの合計（図の欄に使える高さを、左の欄から引いて決める）。行は字の折り返しで高さが変わるので、置いた後に測るしかない
    height: () => [...el.children].reduce((h, e) => h + (e as HTMLElement).offsetHeight, 0),
  };
}
