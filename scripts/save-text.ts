// 文をファイルに書く。受け取るのは、書く文（INPUTS_TEXT）、ファイルの名前（INPUTS_NAME。英小文字・数字・ハイフン・点）、ARTIFACTS_DIR。
// 文は字のまま ARTIFACTS_DIR/save/<名前> に書き、JSON にはパスだけを入れる（開発ルール 2.2 の、AI が返した文をファイルにするノード）。同じ名前は、書き直す（開発ルール 2.3）。
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const fail = (why: string): never => {
  throw new Error(`save-text: ${why}`);
};
const name = process.env.INPUTS_NAME ?? "";
if (!/^[a-z0-9][a-z0-9.-]*$/.test(name)) fail("INPUTS_NAME must be a-z, 0-9, - and . (not starting with .).");
const dir = join(process.env.ARTIFACTS_DIR || fail("ARTIFACTS_DIR is not set."), "save");
mkdirSync(dir, { recursive: true });
const path = join(dir, name);
writeFileSync(path, process.env.INPUTS_TEXT ?? fail("INPUTS_TEXT is not set."));
process.stdout.write(JSON.stringify({ path }));
