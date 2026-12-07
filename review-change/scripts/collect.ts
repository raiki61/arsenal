// ラッパー: Archon から届いた値（基準のブランチと作業ディレクトリ）を読み、差分を集める本体（core/collect/）に渡す。判断と整形は本体が行う。
import { collect } from "../../core/collect/collect";

try {
  console.log(JSON.stringify(collect(process.cwd(), process.env.BASE_BRANCH ?? "", process.env.ARTIFACTS_DIR ?? "")));
} catch (error) {
  // process.exit() は呼ばない。bun が標準出力を流し切らずに終わるため（Archon の文書）。
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
