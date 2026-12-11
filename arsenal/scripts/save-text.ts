// INPUTS_TEXT を ARTIFACTS_DIR/save/<INPUTS_NAME> に字のまま書き、{ path } を返す。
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
