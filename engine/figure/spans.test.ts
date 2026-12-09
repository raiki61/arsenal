import { expect, test } from "bun:test";
import { fields, render, type Span, spans, type Tag } from "./spans";

// テスト用の小さい範囲。つなぐコードが返す形（path のある範囲は部品、無い範囲は部品の間の字）を、手で作る。本物の部品とつなぐコードは使わない。
// HTML で意味を持つ字（& < > "）は、部品、ステップの字、札の字、色のどれにも入れて、どこも素通しにしないことを確かめる。
const PARTS: Record<string, { path?: string; text: string }[]> = {
  system: [{ path: "personas/a", text: "# 役\n\nA である。\n" }],
  prompt: [{ path: "policies/b", text: '# 方針\n\n- <b> & "c"\n' }, { text: "\n" }, { path: "instructions/c", text: "手順 C\n" }],
};
const parts = (field: string) => PARTS[field];
const TEMPLATE = '$assemble.output.prompt\n\n# 入力 <i> & "j"\n$INPUTS.input\n';
const none = () => undefined; // ワークフローが、入力に値を渡していないとき
const FLOW: Tag = { label: "ワークフローが渡す値", color: "#888", deep: "#555" };
const OWN: Tag = { label: 'ステップの字 <o> & "p"', color: "#999", deep: '#666"><x' };
const tag = (path: string): Tag => ({ label: `札 <t> & "u" ${path}`, color: "#123456", deep: "#654321" });
const text = (list: Span[]) => list.map((span) => span.text).join("");

test("範囲の字を順につなぐと、つないだ文を入れた元の文と一字も違わない", () => {
  const list = spans(TEMPLATE, "$assemble.output.", parts, none);
  expect(text(list)).toBe('# 方針\n\n- <b> & "c"\n\n手順 C\n\n\n# 入力 <i> & "j"\n$INPUTS.input\n');
});

test("部品、つなぎの字、ステップの字、入力の記号を、出どころごとに分ける", () => {
  expect(spans(TEMPLATE, "$assemble.output.", parts, none)).toEqual([
    { from: "material", path: "policies/b", text: '# 方針\n\n- <b> & "c"\n' },
    { from: "join", text: "\n" },
    { from: "material", path: "instructions/c", text: "手順 C\n" },
    { from: "step", text: '\n\n# 入力 <i> & "j"\n' },
    { from: "input", text: "$INPUTS.input", within: "step" },
    { from: "step", text: "\n" },
  ]);
});

// ワークフローの YAML が、ステップの入力 input に渡す値。値の中の記号は、動かすときに入る値。
const passed = (name: string) => (name === "input" ? "## 目的 <k>\n$INPUTS.purpose\n\n$collect.output\n" : undefined);

test("ワークフローが入力に渡す値は、記号の代わりに出し、値の中の記号は記号のまま残す", () => {
  const list = spans(TEMPLATE, "$assemble.output.", parts, passed);
  expect(list.slice(3)).toEqual([
    { from: "step", text: '\n\n# 入力 <i> & "j"\n' },
    { from: "workflow", text: "## 目的 <k>\n" },
    { from: "input", text: "$INPUTS.purpose", within: "workflow" },
    { from: "workflow", text: "\n\n" },
    { from: "input", text: "$collect.output", within: "workflow" },
    { from: "workflow", text: "\n" },
    { from: "step", text: "\n" },
  ]);
  const html = render(list, tag, OWN, FLOW);
  expect(html).toContain(
    '</div><div class="part flow" style="--c:#888;--d:#555"><div class="tag">ワークフローが渡す値</div>## 目的 &lt;k&gt;\n<mark title="動かすときに入る値">$INPUTS.purpose</mark>',
  );
});

test("つなぐコードが返さない欄を指す記号は、止める", () => {
  expect(() => spans("$assemble.output.nothing", "$assemble.output.", parts, none)).toThrow("nothing");
});

test("文が指している、つなぐコードの出力の欄を挙げる", () => {
  expect(fields("$assemble.output.system と $INPUTS.input と $assemble.output.prompt", "$assemble.output.")).toEqual(["system", "prompt"]);
});

test("HTML にしても、札の字のほかは 1 字も落とさず、足さない", () => {
  const list = spans(`$assemble.output.system\n${TEMPLATE}`, "$assemble.output.", parts, passed);
  const shown = render(list, tag, OWN, FLOW)
    .replace(/<div class="tag">[^<]*<\/div>/g, "")
    .replace(/<[^>]*>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");
  expect(shown).toBe(text(list));
});

test("HTML は、部品を札の付いた入れ物に、入力の記号を印にし、入れ物の頭の改行は外に出す", () => {
  const html = render(spans(TEMPLATE, "$assemble.output.", parts, none), tag, OWN, FLOW);
  expect(html).toContain('<div class="part" style="--c:#123456;--d:#654321"><div class="tag">札 &lt;t&gt; &amp; &quot;u&quot; policies/b</div># 方針');
  expect(html).toContain("&lt;b&gt; &amp; &quot;c&quot;");
  expect(html).toContain(
    '\n\n<div class="part own" style="--c:#999;--d:#666&quot;&gt;&lt;x"><div class="tag">ステップの字 &lt;o&gt; &amp; &quot;p&quot;</div># 入力 &lt;i&gt; &amp; &quot;j&quot;\n<mark title="動かすときに入る値">$INPUTS.input</mark>\n</div>',
  );
});
