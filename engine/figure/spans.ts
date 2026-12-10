// 流れの図の、AI に渡る文の範囲。AI のノードの文（systemPrompt と prompt）の 1 本を、出どころごとの範囲に分け（spans）、範囲ごとに印を付けた HTML にする（render）。
// 範囲のデータと、その見た目を、別の関数に分けて持つ。配置の道具（elkjs）を読み込まないので、テストから単独で呼べる。
// 部品の範囲は、つなぐコード（engine/assemble/assemble.ts の parts）が返す物をそのまま受ける。つなぎ方は、ここに写さない。
// 入れた日: 2026-12-10
// 外す条件: 流れの図（figure.ts）を外すとき。

// 範囲 1 つ。text を順につなぐと、AI に渡る文（動かすときに入る値は、$ の記号のまま）と一字も違わない。
export type Span =
  | { from: "material"; path: string; text: string } // 部品。path は、with: に書いた名前（種類/名前）
  | { from: "join"; text: string } // 部品の間の、つなぐコードが挟んだ字
  | { from: "step"; text: string } // ステップの YAML が直に書いた字
  | { from: "workflow"; text: string } // ワークフローの YAML が、ステップの入力に渡す値として書いた字
  | { from: "input"; text: string; within: "step" | "workflow" }; // 動かすときに入る値の記号（$collect.output など）。within は、その記号を書いた YAML

export const esc = (body: string) => body.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

// 文を、$ の記号（Archon が動かすときに値を入れる記号。$INPUTS.<名前>、$<ノード>.output.<欄>、$ARTIFACTS_DIR など）とそのほかの字に切る。偶数番めが字、奇数番めが記号。
const tokens = (template: string) => template.split(/(\$[A-Za-z_][\w-]*(?:\.[\w-]+)*)/);
// $INPUTS.<名前> の記号の、名前。ほかの記号なら undefined。
export const inputName = (ref: string) => ref.match(/^\$INPUTS\.([\w-]+)$/)?.[1];
// $<ノード>.output.<欄>… の記号の、ノードの id と、出力の中の欄の道（欄の無い記号は、空の並び）。ほかの記号なら undefined。
export const outputOf = (ref: string): { node: string; path: string[] } | undefined => {
  const [, node, path = ""] = ref.match(/^\$([\w-]+)\.output((?:\.[\w-]+)*)$/) ?? [];
  return node === undefined ? undefined : { node, path: path.split(".").slice(1) };
};
// template が指している、つなぐコードの出力の欄の名前。output は、その出力を指す記号の頭（$<つなぐノードの id>.output.）。
export const fields = (template: string, output: string): string[] => tokens(template).flatMap((part, i) => (i % 2 === 1 && part.startsWith(output) ? [part.slice(output.length)] : []));

// 文を、書いた YAML ごとの字と、記号に分ける（部品の範囲には、まだ分けない）。下の spans と、記号に値の出どころを付けた文（figure.ts の Work）が、この切り方を使う。
// template は、AI のノードの文。passed は、ワークフローの YAML が、ステップの入力（$INPUTS.<名前>）に渡す値。渡していれば、記号の代わりにその値を出す（値の中の記号は、動かすときに入る値なので、記号のまま）。
type Layer = Extract<Span, { from: "step" | "workflow" | "input" }>;
export function layers(template: string, passed: (name: string) => string | undefined): Layer[] {
  const out: Layer[] = [];
  for (const [i, part] of tokens(template).entries()) {
    if (part === "") continue;
    const value = i % 2 === 1 ? passed(inputName(part) ?? "") : undefined;
    if (i % 2 === 0) out.push({ from: "step", text: part });
    else if (value !== undefined) {
      for (const [k, piece] of tokens(value).entries()) if (piece !== "") out.push(k % 2 === 0 ? { from: "workflow", text: piece } : { from: "input", text: piece, within: "workflow" });
    } else out.push({ from: "input", text: part, within: "step" });
  }
  return out;
}
// layers の範囲のうち、つなぐコードの出力を指す記号（output で始まる、ステップの文の記号）を、部品ごとの範囲に替える。output は、その出力を指す記号の頭（$<つなぐノードの id>.output.）。
// parts は、つなぐコードの出力の欄の、部品ごとの範囲（path の無い範囲は、部品の間の字。欄が無ければ undefined）。
// 壊れた配線を、範囲でそれらしく見せないように、つなぐコードが返さない欄を指す記号では止める。
export function spans(template: string, output: string, parts: (field: string) => { path?: string; text: string }[] | undefined, passed: (name: string) => string | undefined): Span[] {
  return layers(template, passed).flatMap((span): Span[] => {
    if (span.from !== "input" || span.within !== "step" || !span.text.startsWith(output)) return [span];
    const field = span.text.slice(output.length);
    const found = parts(field);
    if (found === undefined) throw new Error(`${span.text} の欄 ${field} を、つなぐコードが返さない`);
    return found.map(({ path, text }) => (path === undefined ? { from: "join", text } : { from: "material", path, text }));
  });
}

// 範囲の並びを HTML にする。部品は、種類の色の薄い地と札の付いた入れ物にする。ステップの字と、ワークフローが渡す値は、それぞれ続く分を 1 つの入れ物にする（中の記号は印にする）。
// 字は 1 字も落とさない。入れ物の頭の改行と、部品の間のつなぎの字は、入れ物の外にそのまま出す（空きの行として見える）。
// tag は、部品の名前から、札を引く。own は、ステップの字の入れ物の札。flow は、ワークフローが渡す値の入れ物の札。
export type Tag = { label: string; color: string; deep: string }; // 札の字、地の元の色、字の色（地の上で読める濃い色）
export function render(list: Span[], tag: (path: string) => Tag, own: Tag, flow: Tag): string {
  const box = (html: string, { label, color, deep }: Tag, kind: string) => {
    const [, head = "", rest = ""] = html.match(/^(\n*)([\s\S]*)$/) ?? []; // esc は改行を変えないので、esc の後で頭の改行を切れる
    return rest === "" ? head : `${head}<div class="part${kind}" style="--c:${esc(color)};--d:${esc(deep)}"><div class="tag">${esc(label)}</div>${rest}</div>`;
  };
  const out: string[] = [];
  let pending = ""; // ステップの字か、ワークフローが渡す値の、続いている分。書いた YAML が替わる所と、部品の前と、終わりで、1 つの入れ物にする
  let within: "step" | "workflow" = "step";
  const flush = () => {
    out.push(within === "step" ? box(pending, own, " own") : box(pending, flow, " flow"));
    pending = "";
  };
  for (const span of list) {
    if (span.from === "join" || span.from === "material") {
      flush();
      out.push(span.from === "join" ? esc(span.text) : box(esc(span.text), tag(span.path), ""));
      continue;
    }
    const next = span.from === "input" ? span.within : span.from;
    if (next !== within) flush();
    within = next;
    pending += span.from === "input" ? `<mark title="動かすときに入る値">${esc(span.text)}</mark>` : esc(span.text);
  }
  flush();
  return out.join("");
}
