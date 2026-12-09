// 画面を撮る。受け取るのは、見る物（INPUTS_PAGE。HTML のファイルの絶対パスか URL）、場面の一覧（INPUTS_SCENES。JSON のファイルの絶対パス）、ARTIFACTS_DIR。
// 場面は [{ "name": 英小文字・数字・ハイフン, "width": 幅, "height": 高さ, "run": 開いた後に評価する式（任意。Promise なら待つ） }] で、場面ごとに開き直して、幅と高さの分を撮る。
// 画像は ARTIFACTS_DIR/shoot/<name>.png に書き、JSON には場面の名前とパスだけを入れる（開発ルール 2.2）。ブラウザは、PATH にある Chrome 系を使う（cdp.ts）。
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open } from "./cdp";

const fail = (why: string): never => {
  throw new Error(`shoot: ${why}`);
};
const env = (name: string) => process.env[name] || fail(`${name} is not set.`);
const page = env("INPUTS_PAGE");
const url = /^[a-z]+:/i.test(page) ? page : Bun.pathToFileURL(page).href;
const scenes: { name: string; width: number; height: number; run?: string }[] = JSON.parse(readFileSync(env("INPUTS_SCENES"), "utf8"));
if (!Array.isArray(scenes) || scenes.length === 0) fail("the scenes file holds no scene.");
for (const s of scenes) if (!/^[a-z0-9-]+$/.test(String(s.name)) || !(s.width > 0 && s.height > 0)) fail(`bad scene ${JSON.stringify(s)}: give name (a-z, 0-9, -), width and height.`);
const dir = join(env("ARTIFACTS_DIR"), "shoot");
mkdirSync(dir, { recursive: true });
const { send, event, close } = await open(join(dir, ".profile"));
try {
  await send("Page.enable");
  const images = [];
  for (const s of scenes) {
    await send("Emulation.setDeviceMetricsOverride", { width: s.width, height: s.height, deviceScaleFactor: 1, mobile: false });
    const loaded = event("Page.loadEventFired");
    if ((await send("Page.navigate", { url })).errorText) fail(`could not open ${url}.`);
    await loaded;
    for (const expression of [s.run, "new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))"]) {
      const thrown = expression && (await send("Runtime.evaluate", { expression, awaitPromise: true })).exceptionDetails; // 後の式は、描き終わるのを待つ
      if (thrown) fail(`the run of scene ${s.name} threw: ${JSON.stringify(thrown)}`);
    }
    const path = join(dir, `${s.name}.png`);
    writeFileSync(path, Buffer.from(String((await send("Page.captureScreenshot", { format: "png" })).data), "base64"));
    images.push({ scene: s.name, path });
  }
  process.stdout.write(JSON.stringify({ images })); // process.exit を呼ばない。パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）
} finally {
  await close();
}
