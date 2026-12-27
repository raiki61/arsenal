// ワークフローから script: で直に、字（INPUTS_TEXT）をファイルに書く入口。run-file は共有の物で、script: で呼ばないので、別に置く。
import { writeRunText } from "./run-file";

const fail = (why: string): never => {
  throw new Error(`save-text: ${why}`);
};
const name = process.env.INPUTS_NAME ?? "";
if (!/^[a-z0-9][a-z0-9.-]*$/.test(name)) fail("INPUTS_NAME must be a-z, 0-9, - and . (not starting with .).");
const path = writeRunText("save", name, process.env.INPUTS_TEXT ?? fail("INPUTS_TEXT is not set."));
process.stdout.write(JSON.stringify({ path }));
