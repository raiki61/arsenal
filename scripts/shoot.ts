// 見る物（INPUTS_PAGE）を、場面の一覧（INPUTS_SCENES）の場面ごとに開き直して撮る。run が投げても止めずに撮り、error に入れる（1 つの誤りで全部を失わず、押しても変わらないことを見分けるため）。
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { open } from "./cdp";

const fail = (why: string): never => {
  throw new Error(`shoot: ${why}`);
};
const env = (name: string) => process.env[name] || fail(`${name} is not set.`);
const page = env("INPUTS_PAGE");
const url = isAbsolute(page) ? Bun.pathToFileURL(page).href : page;
const { scenes }: { scenes: { name: string; width: number; height: number; run?: string }[] } = JSON.parse(readFileSync(env("INPUTS_SCENES"), "utf8"));
for (const s of scenes?.length ? scenes : fail("the scenes file holds no scene."))
  if (!/^[a-z0-9-]+$/.test(String(s.name)) || !(s.width > 0 && s.height > 0)) fail(`bad scene ${JSON.stringify(s)}: give name (a-z, 0-9, -), width and height.`);
const into = /^[a-z0-9-]+$/.test(env("INPUTS_INTO")) ? env("INPUTS_INTO") : fail("INPUTS_INTO must be a-z, 0-9 and -.");
mkdirSync(join(env("ARTIFACTS_DIR"), "shoot"), { recursive: true });
const dir = mkdtempSync(join(env("ARTIFACTS_DIR"), "shoot", `${into}-`)); // 同じ実行で 2 回撮っても上書きしない
const { send, event, close } = await open(join(dir, ".profile"));
try {
  await send("Page.enable");
  const images = [];
  for (const s of scenes) {
    await send("Emulation.setDeviceMetricsOverride", { width: s.width, height: s.height, deviceScaleFactor: 1, mobile: false });
    const loaded = event("Page.loadEventFired");
    if ((await send("Page.navigate", { url })).errorText) fail(`could not open ${url}.`);
    await loaded;
    type Ran = { result?: { value?: unknown }; exceptionDetails?: { exception?: { description?: string }; text?: string } };
    const ran: Ran = s.run ? await send("Runtime.evaluate", { expression: `(async () => {\n${s.run}\n})()`, awaitPromise: true, returnByValue: true }) : {};
    const thrown = ran.exceptionDetails;
    await send("Runtime.evaluate", { expression: "new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))", awaitPromise: true });
    const path = join(dir, `${s.name}.png`);
    writeFileSync(path, Buffer.from(String((await send("Page.captureScreenshot", { format: "png" })).data), "base64"), { flag: "wx" }); // 同じ名前の場面の上書きは、撮れていない場面を隠すので失敗させる
    images.push({ scene: s.name, path, ...(thrown ? { error: String(thrown.exception?.description ?? thrown.text) } : { result: ran.result?.value }) });
  }
  process.stdout.write(JSON.stringify({ images })); // process.exit を呼ばない。パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）
} finally {
  await close();
}
