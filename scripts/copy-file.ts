// INPUTS_FILE を ARTIFACTS_DIR/copy/ に写す。直しを、使う人のファイルでなく写しに当てるため。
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
