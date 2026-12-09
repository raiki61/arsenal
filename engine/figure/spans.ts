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
  | { from: "input"; text: string }; // 動かすときに入る値の記号（$INPUTS.input など）

export const esc = (body: string) => body.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

// 文を、$ の記号とそのほかの字に切る。偶数番めが字、奇数番めが記号。
const tokens = (template: string) => template.split(/(\$[A-Za-z_][\w-]*(?:\.[\w-]+)*)/);
// template が指している、つなぐコードの出力の欄の名前。output は、その出力を指す記号の頭（$<つなぐノードの id>.output.）。
export const fields = (template: string, output: string): string[] => tokens(template).flatMap((part, i) => (i % 2 === 1 && part.startsWith(output) ? [part.slice(output.length)] : []));

// template は、AI のノードの文。parts は、つなぐコードの出力の欄の、部品ごとの範囲（path の無い範囲は、部品の間の字。欄が無ければ undefined）。
// 壊れた配線を、範囲でそれらしく見せないように、つなぐコードが返さない欄を指す記号では止める。
export function spans(template: string, output: string, parts: (field: string) => { path?: string; text: string }[] | undefined): Span[] {
  const out: Span[] = [];
  for (const [i, part] of tokens(template).entries()) {
    if (part === "") continue;
    if (i % 2 === 0) out.push({ from: "step", text: part });
    else if (!part.startsWith(output)) out.push({ from: "input", text: part });
    else {
      const field = part.slice(output.length);
      const found = parts(field);
      if (found === undefined) throw new Error(`${part} の欄 ${field} を、つなぐコードが返さない`);
      for (const { path, text } of found) out.push(path === undefined ? { from: "join", text } : { from: "material", path, text });
    }
  }
  return out;
}

// 範囲の並びを HTML にする。部品は、種類の色の薄い地と札の付いた入れ物、ステップの字と入力の記号は、続けて 1 つの入れ物（地は無い）にする。
// 字は 1 字も落とさない。入れ物の頭の改行と、部品の間のつなぎの字は、入れ物の外にそのまま出す（空きの行として見える）。
// tag は、部品の名前から、札を引く。own は、ステップの字の入れ物の札。
export type Tag = { label: string; color: string; deep: string }; // 札の字、地の元の色、字の色（地の上で読める濃い色）
export function render(list: Span[], tag: (path: string) => Tag, own: Tag): string {
  const box = (html: string, { label, color, deep }: Tag, kind: string) => {
    const [, head = "", rest = ""] = html.match(/^(\n*)([\s\S]*)$/) ?? []; // esc は改行を変えないので、esc の後で頭の改行を切れる
    return rest === "" ? head : `${head}<div class="part${kind}" style="--c:${esc(color)};--d:${esc(deep)}"><div class="tag">${esc(label)}</div>${rest}</div>`;
  };
  const out: string[] = [];
  let pending = ""; // ステップの字と入力の記号。次の部品の前か終わりで、1 つの入れ物にする
  const flush = () => {
    out.push(box(pending, own, " own"));
    pending = "";
  };
  for (const span of list) {
    if (span.from === "step") pending += esc(span.text);
    else if (span.from === "input") pending += `<mark title="動かすときに入る値">${esc(span.text)}</mark>`;
    else {
      flush();
      out.push(span.from === "join" ? esc(span.text) : box(esc(span.text), tag(span.path), ""));
    }
  }
  flush();
  return out.join("");
}
