// Chrome 系のブラウザをヘッドレスで、DevTools のプロトコル（CDP）から動かす。
// スクリプトは外部のパッケージを使えない（開発ルールの「スクリプト（`arsenal/scripts/`）と組み立てのコード（`engine/assemble/`）は、外部のパッケージに依存させない」）ので、CDP を直に話す。手書きで困る壊れ方が出たら、出来合いのクライアントに替えるかを決める（方式設計書の「決めていない事項」）。
import { rmSync } from "node:fs";

const BROWSERS = ["chrome-headless-shell", "chromium", "chromium-browser", "google-chrome", "google-chrome-stable"];
const fail = (why: string): never => {
  throw new Error(`cdp: ${why}`);
};

export async function open(profile: string) {
  const browser = BROWSERS.find((name) => Bun.which(name)) ?? fail(`no Chrome-family browser; put one of ${BROWSERS.join(", ")} on PATH.`);
  const proc = Bun.spawn([browser, "--headless", "--hide-scrollbars", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank"], { stdout: "ignore", stderr: "pipe" }); // ポートは 0 で選ばせ、標準エラーの URL から読む（並んで動く実行とぶつからない）
  const close = () => {
    proc.kill();
    return proc.exited.then(() => rmSync(profile, { recursive: true, force: true })); // 落ちきる前に消すと、ブラウザが設定のフォルダを書き戻す
  };
  try {
    const log: string[] = [];
    for await (const chunk of proc.stderr.pipeThrough(new TextDecoderStream())) if (log.push(chunk) && log.join("").includes("ws://")) break;
    const host = log.join("").match(/ws:\/\/([^/]+)\//)?.[1] ?? fail(`the browser did not start: ${log.join("")}`);
    const pages: { type: string; webSocketDebuggerUrl: string }[] = await (await fetch(`http://${host}/json`)).json();
    const ws = new WebSocket(pages.find((t) => t.type === "page")?.webSocketDebuggerUrl ?? fail("the browser has no page."));
    await new Promise((done, no) => Object.assign(ws, { onopen: done, onerror: () => no(new Error("cdp: could not connect to the browser.")) }));
    const waiting = new Map<unknown, (reply: { result?: Record<string, unknown>; error?: unknown }) => void>();
    const settle = (reply: { id?: number; method?: string; result?: Record<string, unknown>; error?: unknown }) => waiting.get(reply.id ?? reply.method)?.(reply);
    ws.onmessage = (m) => settle(JSON.parse(String(m.data)));
    ws.onclose = () => waiting.forEach((reject) => void reject({ error: "the browser closed" }));
    const event = (key: unknown) => new Promise<Record<string, unknown>>((done, no) => waiting.set(key, (r) => (r.error ? no(new Error(`cdp: ${JSON.stringify(r.error)}`)) : done(r.result ?? {}))));
    let id = 0;
    const send = (method: string, params = {}) => {
      ws.send(JSON.stringify({ id: ++id, method, params }));
      return event(id);
    };
    return { send, event, close };
  } catch (error) {
    await close();
    throw error;
  }
}
