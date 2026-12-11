// 目的の文書を 1 つ決め、その絶対パスを返す（path。無ければ空）。対象のリポジトリの作業ツリーで動く。
// 受け取るのは、渡された目的の文書（INPUTS_GIVEN。空なら無い）と、無いときに順に見る文書の並び（INPUTS_FALLBACK。空白で区切ったパス。空なら見ない）。
// 渡された目的が読めないときは、失敗させる。黙って次の文書に替えると、渡した物と別の目的で進むため（方式設計書の「設計の考え方」の 3）。
// 並びの文書は、無いか読めなければ飛ばす。どれも読めなければ、空を返す（目的が無いことを、受け取る側が扱う）。
// どの文書を並べるかは、呼ぶ側が決める。変更の目的は対象の文書からは読めず、今ある物の目的は読めるため、出典が呼ぶ側ごとに違う。
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const readable = (file: string): boolean => {
  try {
    return readFileSync(file, "utf8").trim() !== "";
  } catch {
    return false;
  }
};
const given = (process.env.INPUTS_GIVEN ?? "").trim();
if (given !== "" && !readable(resolve(given)))
  throw new Error(`pick-purpose: cannot read the purpose document ${given} (missing, empty or not a file). Pass a readable file, or leave the purpose out.`);
const fallback = (process.env.INPUTS_FALLBACK ?? "")
  .split(/\s+/)
  .filter(Boolean)
  .map((file) => resolve(file));
const path = given !== "" ? resolve(given) : (fallback.find(readable) ?? "");
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ path }));
