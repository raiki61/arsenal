// 画面を撮る。受け取るのは、見る物（INPUTS_PAGE。HTML のファイルの絶対パスか URL）、場面の一覧（INPUTS_SCENES。JSON のファイルの絶対パス）、置き先の名前（INPUTS_INTO）、ARTIFACTS_DIR。
// 場面の一覧は { "scenes": [{ "name": 英小文字・数字・ハイフン（場面ごとに違う名前）, "width": 幅, "height": 高さ, "run": 開いた後に実行する async 関数の本体（任意。await と return が使え、終わるまで待つ） }] } で（ほかの欄は読まない）、場面ごとに開き直して、幅と高さの分を撮る。
// 画像は ARTIFACTS_DIR/shoot/<置き先の名前>-<乱数>/<name>.png に書き、JSON には場面の名前とパスと、run が返した値（result）か、投げたときはその文（error）を入れる（開発ルール 2.2）。ブラウザは、PATH にある Chrome 系を使う（cdp.ts）。run が投げても止めずに、その時の画面を撮る。押しても変わらない、などを、画像と error で見分けさせるため（場面を AI が書く使い方で、1 つの誤りで全部を失わない）。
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
const dir = mkdtempSync(join(env("ARTIFACTS_DIR"), "shoot", `${into}-`)); // 呼ぶたびに別のフォルダにする（繰り返しの回ごとの画像を、上書きせずに残す）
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
    await send("Runtime.evaluate", { expression: "new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))", awaitPromise: true }); // 描き終わるのを待つ
    const path = join(dir, `${s.name}.png`);
    writeFileSync(path, Buffer.from(String((await send("Page.captureScreenshot", { format: "png" })).data), "base64"), { flag: "wx" }); // 同じ名前の場面で上書きすると、撮れていない場面に誰も気づかないため、失敗させる
    images.push({ scene: s.name, path, ...(thrown ? { error: String(thrown.exception?.description ?? thrown.text) } : { result: ran.result?.value }) });
  }
  process.stdout.write(JSON.stringify({ images })); // process.exit を呼ばない。パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）
} finally {
  await close();
}
