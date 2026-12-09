// 画面を撮る。受け取るのは、見る物（INPUTS_PAGE。HTML のファイルの絶対パスか URL）、場面の一覧（INPUTS_SCENES。JSON のファイルの絶対パス）、置き先の名前（INPUTS_INTO）、ARTIFACTS_DIR。
// 場面の一覧は { "scenes": [{ "name": 英小文字・数字・ハイフン, "width": 幅, "height": 高さ, "run": 開いた後に実行する async 関数の本体（任意。await と return が使え、終わるまで待つ） }] } で（ほかの欄は読まない）、場面ごとに開き直して、幅と高さの分を撮る。
// 画像は ARTIFACTS_DIR/shoot/<置き先の名前>/<name>.png に書き、JSON には場面の名前とパスと、run が投げたときはその文（error）を入れる（開発ルール 2.2）。ブラウザは、PATH にある Chrome 系を使う（cdp.ts）。run が投げても止めずに、その時の画面を撮る。押しても変わらない、などを、画像と error で見分けさせるため（場面を AI が書く使い方で、1 つの誤りで全部を失わない）。
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open } from "./cdp";

const fail = (why: string): never => {
  throw new Error(`shoot: ${why}`);
};
const env = (name: string) => process.env[name] || fail(`${name} is not set.`);
const page = env("INPUTS_PAGE");
const url = /^[a-z]+:/i.test(page) ? page : Bun.pathToFileURL(page).href;
const { scenes }: { scenes: { name: string; width: number; height: number; run?: string }[] } = JSON.parse(readFileSync(env("INPUTS_SCENES"), "utf8"));
if (!Array.isArray(scenes) || scenes.length === 0) fail("the scenes file holds no scene.");
for (const s of scenes) if (!/^[a-z0-9-]+$/.test(String(s.name)) || !(s.width > 0 && s.height > 0)) fail(`bad scene ${JSON.stringify(s)}: give name (a-z, 0-9, -), width and height.`);
const into = /^[a-z0-9-]+$/.test(env("INPUTS_INTO")) ? env("INPUTS_INTO") : fail("INPUTS_INTO must be a-z, 0-9 and -.");
const dir = join(env("ARTIFACTS_DIR"), "shoot", into);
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
    const thrown =
      s.run &&
      ((await send("Runtime.evaluate", { expression: `(async () => {\n${s.run}\n})()`, awaitPromise: true })).exceptionDetails as { exception?: { description?: string }; text?: string } | undefined);
    await send("Runtime.evaluate", { expression: "new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))", awaitPromise: true }); // 描き終わるのを待つ
    const path = join(dir, `${s.name}.png`);
    writeFileSync(path, Buffer.from(String((await send("Page.captureScreenshot", { format: "png" })).data), "base64"));
    images.push({ scene: s.name, path, ...(thrown ? { error: String(thrown.exception?.description ?? thrown.text) } : {}) });
  }
  process.stdout.write(JSON.stringify({ images })); // process.exit を呼ばない。パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）
} finally {
  await close();
}
