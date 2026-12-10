// ファイルを写す。受け取るのは、写す元のファイルの絶対パス（INPUTS_FILE）と ARTIFACTS_DIR。
// 元と同じ名前で ARTIFACTS_DIR/copy/<名前> に写し、JSON にはパスだけを入れる。直しを使う人のファイルでなく写しに当てるために使う。同じ名前は、写し直す（開発ルール 2.3）。
import { copyFileSync, mkdirSync } from "node:fs";
import { basename, isAbsolute, join } from "node:path";

const fail = (why: string): never => {
  throw new Error(`copy-file: ${why}`);
};
const file = process.env.INPUTS_FILE ?? "";
if (!isAbsolute(file)) fail("INPUTS_FILE must be an absolute path of a file.");
const dir = join(process.env.ARTIFACTS_DIR || fail("ARTIFACTS_DIR is not set."), "copy");
mkdirSync(dir, { recursive: true });
const path = join(dir, basename(file));
copyFileSync(file, path);
process.stdout.write(JSON.stringify({ path }));
