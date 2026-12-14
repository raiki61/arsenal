// INPUTS_TEXT を ARTIFACTS_DIR/save/<INPUTS_NAME> に字のまま書き、{ path } を返す。
// ワークフローから script: で直に呼ぶ入口で、書くのは run-file の writeRunText である（run-file は共有の物で、script: で呼ばない）。
import { writeRunText } from "./run-file";

const fail = (why: string): never => {
  throw new Error(`save-text: ${why}`);
};
const name = process.env.INPUTS_NAME ?? "";
if (!/^[a-z0-9][a-z0-9.-]*$/.test(name)) fail("INPUTS_NAME must be a-z, 0-9, - and . (not starting with .).");
const path = writeRunText("save", name, process.env.INPUTS_TEXT ?? fail("INPUTS_TEXT is not set."));
process.stdout.write(JSON.stringify({ path }));
