// 言い直した行が、問題の生まれる元に名指した行（arises_from）を確かめる関数。言い直した行の問題を集める関数が読み込む、共有の物である。Archon が script: で呼ぶ物ではない。
// 名指せるのは、自分の手段を持つ別の行で、名指し返していない行だけである。名指しの無い行は 0 にする。
import { blank, type Restated } from "./restate-problems";

export function origins(rows: Map<number, Restated>, count: number, add: (n: number, msg: string) => void) {
  for (const [n, c] of rows) {
    const from = c.arises_from;
    if (!Number.isInteger(from) || from < 0 || from > count || from === n) add(n, `arises_from must be 0 or the number of another line, 1 to ${count}`);
    if (!Number.isInteger(from) || from < 1 || from > count || from === n) continue;
    const origin = rows.get(from);
    if (origin === undefined) add(n, `arises_from names line ${from}, which has no entry`);
    else if (blank(origin.proposed)) add(n, `arises_from names line ${from}, which proposes no means`);
    else if (origin.arises_from === n) add(n, `arises_from names line ${from}, whose arises_from names line ${n} back (one of the two must be 0)`);
  }
}
