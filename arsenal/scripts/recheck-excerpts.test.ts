// 抜き書きを取り直して照合するスクリプト（recheck-excerpts.ts）のテスト。網に出ずに確かめられる所だけを確かめる（取り直しの宛先は、名前の引けない .invalid にする）。
// 字のままあるかの照合の形は、同じファイルの照合の形の関数（normalize と safeUrl）を直に呼んで確かめる（スクリプトの本体は、import.meta.main のときだけ動く）。
import { expect, test } from "bun:test";
import { join } from "node:path";
import { normalize, safeUrl } from "./recheck-excerpts";

function run(classes: object[]) {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "recheck-excerpts.ts")], { env: { PATH: process.env.PATH ?? "", INPUTS_FOUND: JSON.stringify({ classes }) } });
  if (child.exitCode !== 0) throw new Error(child.stderr.toString());
  return JSON.parse(child.stdout.toString());
}
const x = (id: string, url: string, excerpt = "an excerpt of more than twenty characters") => ({ id, url, excerpt });

test("短い抜き書き（札を外すと短くなる物を含む）と、網に出してよくない URL は、取りに行かずに落とし、種類ごとに 6 つを超えた物は照合しない", () => {
  const many = Array.from({ length: 7 }, (_, i) => x(`m${i}`, "http://example.org/"));
  const out = run([
    { id: "c1", excerpts: [x("x1", "https://example.org/", "too short"), x("x2", "https://10.0.0.1/"), x("x3", "https://example.org/", '<div class="long-markup"><span>tiny</span></div>')] },
    { id: "c2", excerpts: many },
  ]);
  expect(out.status["c1/x1"]).toEqual({ state: "dropped", why: "the excerpt is shorter than 20 characters once markup and spacing are taken out" });
  expect(out.status["c1/x3"].why).toContain("shorter than 20 characters");
  expect(out.status["c1/x2"].state).toBe("dropped");
  expect(out.status["c2/m0"].state).toBe("dropped");
  expect(out.status["c2/m6"]).toEqual({ state: "unchecked", why: "over the cap of 6 excerpts" });
  expect(out.offline).toBe(false);
});

test("取り直しが 1 つもページに届かなければ、取れなかった物を落とさず、照合していないにし、offline を立てる", () => {
  const out = run([{ id: "c1", excerpts: [x("x1", "https://docs.example.invalid/a"), x("x2", "https://docs.example.invalid/a#part")] }]);
  expect(out.offline).toBe(true);
  expect(out.status["c1/x1"].state).toBe("unchecked");
  expect(out.status["c1/x2"].why).toContain("cannot fetch it again");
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

test("1 つの種類の中で抜き書きの id が重なると、どれが出どころか分からないので失敗する", () => {
  expect(() => run([{ id: "c1", excerpts: [x("x1", "https://a.example.invalid/"), x("x1", "https://b.example.invalid/")] }])).toThrow("class c1 has two excerpts with the same id");
});
