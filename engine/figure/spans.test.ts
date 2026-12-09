import { expect, test } from "bun:test";
import { fields, render, type Span, spans, type Tag } from "./spans";

// テスト用の小さい部品と、つなぐコードの代わり（渡された区切りの字を挟んで、後ろへ足す）。本物の部品とつなぐコードは使わない。
// HTML で意味を持つ字（& < > "）は、部品、ステップの字、札の字、色のどれにも入れて、どこも素通しにしないことを確かめる。
const BODY: Record<string, string> = { "personas/a": "# 役\n\nA である。\n", "policies/b": '# 方針\n\n- <b> & "c"\n', "instructions/c": "手順 C\n" };
const WITH: Record<string, string[]> = { system: ["personas/a"], prompt: ["policies/b", "instructions/c"] };
const join =
  (separator: string) =>
  (field: string, paths: string[]): string | undefined =>
    field in WITH ? paths.map((path) => BODY[path]).join(separator) : undefined;
const listed = (field: string) => WITH[field];
const TEMPLATE = '$assemble.output.prompt\n\n# 入力 <i> & "j"\n$INPUTS.input\n';
const OWN: Tag = { label: 'ステップの字 <o> & "p"', color: "#999", deep: '#666"><x' };
const tag = (path: string): Tag => ({ label: `札 <t> & "u" ${path}`, color: "#123456", deep: "#654321" });
const text = (list: Span[]) => list.map((span) => span.text).join("");

test("範囲の字を順につなぐと、つないだ文を入れた元の文と一字も違わない", () => {
  const list = spans(TEMPLATE, "$assemble.output.", listed, join("\n"));
  expect(text(list)).toBe(`${BODY["policies/b"]}\n${BODY["instructions/c"]}\n\n# 入力 <i> & "j"\n$INPUTS.input\n`);
});

test("部品、つなぎの字、ステップの字、入力の記号を、出どころごとに分ける", () => {
  const list = spans(TEMPLATE, "$assemble.output.", listed, join("\n"));
  expect(list).toEqual([
    { from: "material", path: "policies/b", text: BODY["policies/b"] ?? "" },
    { from: "join", text: "\n" },
    { from: "material", path: "instructions/c", text: BODY["instructions/c"] ?? "" },
    { from: "step", text: '\n\n# 入力 <i> & "j"\n' },
    { from: "input", text: "$INPUTS.input" },
    { from: "step", text: "\n" },
  ]);
});

test("つなぎの字は、つなぐコードの出力から取る（改行 1 つと決め打ちにしない）", () => {
  const list = spans("$assemble.output.prompt", "$assemble.output.", listed, join("\n---\n"));
  expect(list.filter((span) => span.from === "join")).toEqual([{ from: "join", text: "\n---\n" }]);
});

test("つなぐコードが返さない欄を指す記号は、止める", () => {
  expect(() => spans("$assemble.output.nothing", "$assemble.output.", listed, join("\n"))).toThrow("nothing");
});

test("つなぐコードが、途中の呼び出しで出力を返さなければ、空の字にせずに止める", () => {
  const partial = (field: string, paths: string[]) => (paths.length === 1 ? undefined : join("\n")(field, paths));
  expect(() => spans("$assemble.output.prompt", "$assemble.output.", listed, partial)).toThrow("返さない");
});

test("文が指している、つなぐコードの出力の欄を挙げる", () => {
  expect(fields("$assemble.output.system と $INPUTS.input と $assemble.output.prompt", "$assemble.output.")).toEqual(["system", "prompt"]);
});

test("つなぐコードが、部品を後ろへ足す形でなければ、止める", () => {
  const reversed = (field: string, paths: string[]) => join("\n")(field, [...paths].reverse());
  expect(() => spans("$assemble.output.prompt", "$assemble.output.", listed, reversed)).toThrow("後ろへ足す形でない");
});

test("HTML にしても、札の字のほかは 1 字も落とさず、足さない", () => {
  const list = spans(`$assemble.output.system\n${TEMPLATE}`, "$assemble.output.", listed, join("\n"));
  const html = render(list, tag, OWN);
  const shown = html
    .replace(/<div class="tag">[^<]*<\/div>/g, "")
    .replace(/<[^>]*>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");
  expect(shown).toBe(text(list));
});

test("HTML は、部品を札の付いた入れ物に、入力の記号を印にし、入れ物の頭の改行は外に出す", () => {
  const html = render(spans(TEMPLATE, "$assemble.output.", listed, join("\n")), tag, OWN);
  expect(html).toContain('<div class="part" style="--c:#123456;--d:#654321"><div class="tag">札 &lt;t&gt; &amp; &quot;u&quot; policies/b</div># 方針');
  expect(html).toContain("&lt;b&gt; &amp; &quot;c&quot;");
  expect(html).toContain(
    '\n\n<div class="part own" style="--c:#999;--d:#666&quot;&gt;&lt;x"><div class="tag">ステップの字 &lt;o&gt; &amp; &quot;p&quot;</div># 入力 &lt;i&gt; &amp; &quot;j&quot;\n<mark title="動かすときに入る値">$INPUTS.input</mark>\n</div>',
  );
});
