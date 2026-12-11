// 抜き書きを取り直して照合するスクリプト（recheck-excerpts.ts）のテスト。網に出ずに確かめる。
// 照合（check と recheck）は、取り直しの関数に偽のページを渡して確かめ、取り直し（pageText）は、手元の 127.0.0.1 のサーバーに向けて確かめる。
import { afterAll, expect, test } from "bun:test";
import { join } from "node:path";
import { normalize, pageText, recheck, safeUrl } from "./recheck-excerpts";

const x = (id: string, url: string, excerpt = "an excerpt of more than twenty characters") => ({ id, url, excerpt });
const page = (code: number, body: string) => async () => ({ code, body: normalize(body) });

test("短い抜き書き（札を外すと短くなる物を含む）と、網に出してよくない URL は、取りに行かずに落とし、種類ごとに 6 つを超えた物は照合しない", async () => {
  const asked: string[] = [];
  const many = Array.from({ length: 7 }, (_, i) => x(`m${i}`, "https://example.org/"));
  const status = await recheck(
    [
      { id: "c1", excerpts: [x("x1", "https://example.org/", "too short"), x("x2", "https://10.0.0.1/"), x("x3", "https://example.org/", '<div class="long-markup"><span>tiny</span></div>')] },
      { id: "c2", excerpts: many },
    ],
    async (url) => {
      asked.push(url);
      return { code: 200, body: normalize("an excerpt of more than twenty characters") };
    },
  );
  expect(status["c1/x1"]).toEqual({ state: "dropped", why: "the excerpt is shorter than 20 characters once markup and spacing are taken out" });
  expect(status["c1/x3"]?.why).toContain("shorter than 20 characters");
  expect(status["c1/x2"]).toEqual({ state: "dropped", why: "not a URL the machine may fetch (https on a public host name only)" });
  expect(status["c2/m0"]?.state).toBe("kept");
  expect(status["c2/m6"]).toEqual({ state: "unchecked", why: "over the cap of 6 excerpts" });
  expect(asked).toEqual(["https://example.org/"]);
});

test("取り直した本文に字のままある物だけを残し、無い物、2xx でない答え、取り直せない物は、訳を付けて落とす", async () => {
  const one = (excerpt: string) => [{ id: "c1", excerpts: [x("x1", "https://docs.example.org/a", excerpt)] }];
  const text = "The broker redelivers a message until it is acknowledged.";
  expect((await recheck(one("redelivers a message until it is acknowledged"), page(200, text)))["c1/x1"]).toEqual({ state: "kept", why: "" });
  expect((await recheck(one("retries a message until it is acknowledged"), page(200, text)))["c1/x1"]?.why).toContain("not in the text the script fetched");
  expect((await recheck(one("redelivers a message until it is acknowledged"), page(404, text)))["c1/x1"]).toEqual({ state: "dropped", why: "the fetch answered 404" });
  const down = await recheck(one("redelivers a message until it is acknowledged"), async () => {
    throw new Error("unreachable");
  });
  expect(down["c1/x1"]).toEqual({ state: "dropped", why: "cannot fetch it again (Error: unreachable)" });
});

test("照合の形は、HTML の札と文字の参照と飾りの字の違いを、字のままの抜き書きの一致から外さない", () => {
  const body = '<p>The broker <b>redelivers</b> a message &ldquo;until&rdquo; it is acknowledged&nbsp;&#8212; see <a href="/x">[docs](https://x)</a>.</p><script>var a="redelivers";</script>';
  expect(normalize(body)).toContain(normalize('The broker redelivers a message "until" it is acknowledged - see docs'));
  expect(normalize(body)).not.toContain(normalize("The broker retries a message"));
  expect([safeUrl("https://docs.example.org/a"), safeUrl("http://docs.example.org"), safeUrl("https://localhost/"), safeUrl("https://user:pw@example.org/"), safeUrl("https://intranet/")]).toEqual([
    true,
    false,
    false,
    false,
    false,
  ]);
});

test("1 つの種類の中で抜き書きの id が重なると、どれが出どころか分からないので失敗する", async () => {
  const twice = [{ id: "c1", excerpts: [x("x1", "https://a.example.org/"), x("x1", "https://b.example.org/")] }];
  await expect(recheck(twice, page(200, ""))).rejects.toThrow("class c1 has two excerpts with the same id");
});

const big = "a".repeat(3 * 1024 * 1024);
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === "/away") return new Response(null, { status: 302, headers: { location: "https://localhost/next" } });
    if (path === "/sjis") return new Response(new Uint8Array([0x82, 0xa0, 0x82, 0xa2]), { headers: { "content-type": "text/plain; charset=Shift_JIS" } });
    if (path === "/big") return new Response(big);
    return new Response("<p>plain &amp; simple</p>", { headers: { "content-type": "text/html" } });
  },
});
afterAll(() => server.stop(true));
const at = (path: string) => `http://127.0.0.1:${server.port}${path}`;

test("取り直しは、網に出してよくない宛先への転送に付いていかずに 3xx のまま返し、charset で字を読み、頭の 2 MiB で読むのをやめる", async () => {
  expect(await pageText(at("/away"))).toEqual({ code: 302, body: "" });
  expect(await pageText(at("/sjis"))).toEqual({ code: 200, body: "あい" });
  expect(await pageText(at("/plain"))).toEqual({ code: 200, body: "plain & simple" });
  expect((await pageText(at("/big"))).body.length).toBe(2 * 1024 * 1024);
});

test("スクリプトとして動かすと、抜き書きごとの状態を status に返す", () => {
  const found = { classes: [{ id: "c1", excerpts: [x("x1", "https://10.0.0.1/")] }] };
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "recheck-excerpts.ts")], { env: { PATH: process.env.PATH ?? "", INPUTS_FOUND: JSON.stringify(found) } });
  expect(JSON.parse(child.stdout.toString())).toEqual({ status: { "c1/x1": { state: "dropped", why: "not a URL the machine may fetch (https on a public host name only)" } } });
});
