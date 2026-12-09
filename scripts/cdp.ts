// Chrome 系のブラウザを、ヘッドレスで、DevTools のプロトコル（CDP）から動かす口。受け取るのは、ブラウザの設定を置くフォルダ（閉じるときに消す）。
// 返すのは、1 つのページに命令を送る send、出来事を待つ event、閉じる close（命令は CDP の文書 https://chromedevtools.github.io/devtools-protocol/ のとおり）。ブラウザは、PATH にある物を BROWSERS の順に探し、無ければ失敗する。
import { rmSync } from "node:fs";

const BROWSERS = ["chrome-headless-shell", "chromium", "chromium-browser", "google-chrome", "google-chrome-stable", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];

export async function open(profile: string) {
  const browser = BROWSERS.map((name) => Bun.which(name)).find(Boolean);
  if (!browser) throw new Error(`cdp: no Chrome-family browser; put one of ${BROWSERS.join(", ")} on PATH.`);
  const proc = Bun.spawn([browser, "--headless", "--hide-scrollbars", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank"], { stdout: "ignore", stderr: "pipe" }); // 空の設定で、使う人の Chrome の設定に触れない。ポートは 0 でブラウザに選ばせ、標準エラーの URL から読む（並んで動く実行とぶつからない）

  setTimeout(() => proc.kill(), 300_000).unref(); // 止まったブラウザは 5 分で落とし、待っている命令を失敗させる。unref で、済んだ後の終わりを待たせない
  const close = () => {
    proc.kill();
    return proc.exited.then(() => rmSync(profile, { recursive: true, force: true })); // 落ちきる前に消すと、ブラウザが設定のフォルダを書き戻す
  };
  let log = "";
  for await (const chunk of proc.stderr) {
    log += new TextDecoder().decode(chunk);
    if (log.includes("ws://")) break;
  }
  const host = log.match(/ws:\/\/([^/]+)\//)?.[1];
  if (!host) throw new Error(`cdp: the browser did not start: ${log}`, { cause: await close() });
  const pages: { type: string; webSocketDebuggerUrl: string }[] = await (await fetch(`http://${host}/json`)).json();
  const ws = new WebSocket(pages.find((t) => t.type === "page")?.webSocketDebuggerUrl ?? "");
  const waiting = new Map<unknown, (reply: { result?: Record<string, unknown>; error?: unknown }) => void>();
  await new Promise((done) => ws.addEventListener("open", done));
  ws.onmessage = (m) => {
    const reply = JSON.parse(String(m.data));
    waiting.get(reply.id ?? reply.method)?.(reply);
  };
  ws.onclose = () => waiting.forEach((settle) => void settle({ error: "the browser closed" }));
  const event = (key: unknown) => new Promise<Record<string, unknown>>((done, no) => waiting.set(key, (r) => (r.error ? no(new Error(`cdp: ${JSON.stringify(r.error)}`)) : done(r.result ?? {}))));
  let id = 0;
  const send = (method: string, params = {}) => {
    ws.send(JSON.stringify({ id: ++id, method, params }));
    return event(id);
  };
  return { send, event, close };
}
