// 軸（INPUTS_AXES の axes）ごとに、AI が挙げた、リポジトリに在った場所（places。file と、その行の写し quote）を、作業ツリーのファイルに当てて照合する。
// 写しは、空白を詰めて、1 つの行の中に字のまま在るかを見る。file は、リポジトリの根からのパスである。
// 場所ごとに付ける物: state（matched か unmatched）、lines（写しの在る行の番号の全部）、by_change（そのうち、変更が足した行。変更の差分のファイル〔INPUTS_DIFF_PATH〕から読む）、why（unmatched の訳。matched なら空）。
//   by_change を付けるのは、作業ツリーに変更そのものも入っていて、変更が足した物が、変更の前から在った物に見えうるためである。
// リポジトリの外を指すパス（絶対パス、..、外を指すシンボリックリンク）は、開かずに unmatched にする。AI の挙げたパスのまま開くと、使う人の機械のほかのファイルを読むためである。
// 照合できなくても、失敗にせず、AI の答え（決め、訳、場所）も直さない（AI の答えの欠けを、コードで吸わない）。照合が言うのは、写しが在ることだけで、それが要る所に届いているかは確かめない。
// 返す物: path（照合を付けた axes を持つファイル）。
import { readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { addedLines } from "./change-diff";
import { squash } from "./check-ours";
import { slashed, writeRunFile } from "./run-file";
import { repoRoot } from "./tree-hash";

type Place = { file: string; quote: string };
export type Checked = Place & { state: "matched" | "unmatched"; lines: number[]; by_change: number[]; why: string };
function fail(why: string): never {
  throw new Error(`check-places: ${why}`);
}
// root は、リンクを解いた、リポジトリの根の絶対パス。
export function check<A extends { places: Place[] }>(axes: A[], root: string, diff: string): (Omit<A, "places"> & { places: Checked[] })[] {
  const added = addedLines(diff);
  const outside = (path: string) => {
    const rel = relative(root, path);
    return rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel);
  };
  const look = ({ file, quote }: Place): Omit<Checked, keyof Place> => {
    const unmatched = (why: string) => ({ state: "unmatched" as const, lines: [], by_change: [], why });
    const needle = squash(quote);
    if (needle === "") return unmatched("the quote is empty");
    const named = resolve(root, file);
    if (outside(named)) return unmatched("points outside the repository");
    try {
      const real = realpathSync(named);
      if (outside(real)) return unmatched("points outside the repository");
      if (!statSync(real).isFile()) return unmatched("not a file");
      const lines = readFileSync(real, "utf8")
        .split("\n")
        .flatMap((line, i) => (squash(line).includes(needle) ? [i + 1] : []));
      if (lines.length === 0) return unmatched("the quote is on no line of the file");
      const mine = added.get(slashed(relative(root, real)));
      return { state: "matched", lines, by_change: lines.filter((n) => mine?.has(n)), why: "" };
    } catch (e) {
      return unmatched(`the file cannot be read (${(e as NodeJS.ErrnoException).code ?? e})`);
    }
  };
  return axes.map((a) => ({ ...a, places: a.places.map((p) => ({ ...p, ...look(p) })) }));
}

if (import.meta.main) {
  const { axes } = JSON.parse(process.env.INPUTS_AXES || fail("INPUTS_AXES is not set."));
  const diff = readFileSync(process.env.INPUTS_DIFF_PATH || fail("INPUTS_DIFF_PATH is not set."), "utf8");
  const path = writeRunFile("check-places", "axes.json", { axes: check(axes, realpathSync(repoRoot()), diff) });
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ path }));
}
