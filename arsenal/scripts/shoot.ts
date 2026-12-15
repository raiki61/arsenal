// 見る物（INPUTS_PAGE。ファイルの絶対パスか URL）を、場面の一覧の JSON（INPUTS_SCENES。そのパス）の場面ごとに新しいブラウザで開いて撮り、ARTIFACTS_DIR/shoot-<INPUTS_INTO>-*/ に画像を置き、{ images: [{ scene, path, result | error }] } と、同じ物を書いたファイルのパス（path。そのフォルダの images.json）を返す。run が投げた誤りは止めずに撮って error に入れる（押しても変わらないことを見分けるため）。ほかの失敗（開けない、HTTP のエラー〔Chrome は errorText に出さない〕、ブラウザの誤り）は、全体を失敗させる。
// images は、場面の JavaScript が返した値（result）を含み、場面の数と値につれて育つので、スクリプトにはファイルのパスで渡す（開発ルールの「値の渡し方は、型を付けた JSON とファイルの 2 通りにする」）。AI のプロンプトに入れる images は、出力に残す。
// ブラウザは場面ごとに、ARTIFACTS_DIR の下の空のプロファイルで開き直す。使う人のブラウザのログインの状態や cookie も、前の場面の操作と保存した状態も持ち越さない。ページの通信は止めない。
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { open } from "./cdp";
import { slashed } from "./run-file";

const fail = (why: string): never => {
  throw new Error(`shoot: ${why}`);
};
const env = (name: string) => process.env[name] || fail(`${name} is not set.`);
const page = env("INPUTS_PAGE");
const url = isAbsolute(page) ? Bun.pathToFileURL(page).href : new URL(page).href;
const { scenes }: { scenes: { name: string; width: number; height: number; run?: string }[] } = JSON.parse(readFileSync(env("INPUTS_SCENES"), "utf8"));
for (const s of scenes?.length ? scenes : fail("the scenes file holds no scene."))
  if (typeof s.name !== "string" || !/^[a-z0-9-]+$/.test(s.name) || scenes.filter((o) => o.name === s.name).length > 1 || ![s.width, s.height].every((n) => Number.isInteger(n) && n > 0))
    fail(`bad scene ${JSON.stringify(s)}: give a unique name (a-z, 0-9, -), width and height.`);
const into = /^[a-z0-9-]+$/.test(env("INPUTS_INTO")) ? env("INPUTS_INTO") : fail("INPUTS_INTO must be a-z, 0-9 and -.");
const dir = slashed(mkdtempSync(join(env("ARTIFACTS_DIR"), `shoot-${into}-`))); // 同じ実行で 2 回撮っても上書きしない。返すパスの区切りは run-file.ts と同じく /
const images = [];
for (const s of scenes) {
  const { send, event, close } = await open(join(dir, ".profile"));
  try {
    await send("Page.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: s.width, height: s.height, deviceScaleFactor: 1, mobile: false });
    const loaded = event("Page.loadEventFired");
    const { errorText } = await send("Page.navigate", { url });
    if (errorText) fail(`could not open ${url}: ${errorText}.`);
    await loaded;
    type Ran = { result?: { value?: unknown }; exceptionDetails?: { exception?: { description?: string }; text?: string } };
    if (Number(((await send("Runtime.evaluate", { expression: "performance.getEntries()[0]?.responseStatus", returnByValue: true })) as Ran).result?.value) >= 400)
      fail(`${url} answered with an HTTP error.`);
    const { result, exceptionDetails: thrown }: Ran = s.run ? await send("Runtime.evaluate", { expression: `(async () => {\n${s.run}\n})()`, awaitPromise: true, returnByValue: true }) : {};
    await send("Runtime.evaluate", { expression: "new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))", awaitPromise: true });
    const path = `${dir}/${s.name}.png`;
    writeFileSync(path, Buffer.from(String((await send("Page.captureScreenshot", { format: "png" })).data), "base64"));
    images.push({ scene: s.name, path, ...(thrown ? { error: String(thrown.exception?.description ?? thrown.text) } : { result: result?.value }) });
  } finally {
    await close();
  }
}
const path = `${dir}/images.json`;
writeFileSync(path, JSON.stringify({ images }));
process.stdout.write(JSON.stringify({ images, path })); // process.exit を呼ばない。パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）
