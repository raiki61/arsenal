// 流れの図の、AI に渡る文の範囲。AI のノードの文（systemPrompt と prompt）の 1 本を、出どころごとの範囲に分け（spans）、範囲ごとに印を付けた HTML にする（render）。
// 図（figure.ts）から分けた訳: 範囲のデータと見た目を別々に確かめられるようにし、開いた文のほかの入れ物（図の横の列など）にも同じ物を置けるようにする。配置の道具（elkjs）を読み込まないので、テストから単独で呼べる。
// 範囲は、つなぎ方をここに写さずに、つなぐコードを部品を 1 つずつ増やして動かした出力の差で取る（動かすのは呼ぶ側。assembled で受ける）。
// 入れた日: 2026-12-10
// 外す条件: つなぐコード（engine/assemble/）が、つないだ文と一緒に部品ごとの範囲を返すようになったら、spans の差を取る所をそれに替える。

// 範囲 1 つ。text を順につなぐと、AI に渡る文（動かすときに入る値は、$ の記号のまま）と一字も違わない。
export type Span =
  | { from: "material"; path: string; text: string } // 部品。path は、with: に書いた名前（種類/名前）
  | { from: "join"; text: string } // 部品の間の、つなぐコードが挟んだ字
  | { from: "step"; text: string } // ステップの YAML が直に書いた字
  | { from: "input"; text: string }; // 動かすときに入る値の記号（$INPUTS.input など）

export const esc = (body: string) => body.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

// template は、AI のノードの文。output は、つなぐコードの出力を指す記号の頭（$<つなぐノードの id>.output.）。
// listed は、with: の欄に並べた部品の名前。assembled は、その欄に paths だけを並べてつなぐコードを動かした出力（欄が無ければ undefined）。
export function spans(template: string, output: string, listed: (field: string) => string[] | undefined, assembled: (field: string, paths: string[]) => string | undefined): Span[] {
  const out: Span[] = [];
  for (const [i, part] of template.split(/(\$[A-Za-z_][\w-]*(?:\.[\w-]+)*)/).entries()) {
    if (part === "") continue;
    if (i % 2 === 0) out.push({ from: "step", text: part });
    else if (!part.startsWith(output)) out.push({ from: "input", text: part });
    else out.push(...materials(part.slice(output.length), part, listed, assembled));
  }
  return out;
}

// つなぐコードの出力の 1 欄を、部品ごとの範囲に分ける。壊れた配線を、範囲でそれらしく見せないように、合わない所はどれも止める。
function materials(field: string, symbol: string, listed: (field: string) => string[] | undefined, assembled: (field: string, paths: string[]) => string | undefined): Span[] {
  const paths = listed(field);
  const whole = paths === undefined ? undefined : assembled(field, paths);
  if (paths === undefined || whole === undefined) throw new Error(`${symbol} の欄 ${field} が、with: か、つなぐコードの出力に無い`);
  const out: Span[] = [];
  let done = "";
  for (const [i, path] of paths.entries()) {
    const upto = assembled(field, paths.slice(0, i + 1)) ?? "";
    const alone = assembled(field, [path]) ?? "";
    const added = upto.slice(done.length);
    if (!upto.startsWith(done) || !added.endsWith(alone)) throw new Error(`つなぐコードの ${field} が、部品を後ろへ足す形でない（${path}）`);
    const join = added.slice(0, added.length - alone.length);
    if (join !== "") out.push({ from: "join", text: join });
    out.push({ from: "material", path, text: alone });
    done = upto;
  }
  if (done !== whole) throw new Error(`つなぐコードの ${field} が、部品を 1 つずつ足した物と合わない`);
  return out;
}

// 範囲の並びを HTML にする。部品は、種類の色の薄い地と札の付いた入れ物、ステップの字と入力の記号は、続けて 1 つの入れ物（地は無い）にする。
// 字は 1 字も落とさない。入れ物の頭の改行と、部品の間のつなぎの字は、入れ物の外にそのまま出す（空きの行として見える）。
// tag は、部品の名前から、札の字と色を引く。own は、ステップの字の入れ物の、札の字と色。
export function render(list: Span[], tag: (path: string) => { label: string; color: string }, own: { label: string; color: string }): string {
  const box = (html: string, { label, color }: { label: string; color: string }, kind: string) => {
    const [, head = "", rest = ""] = html.match(/^(\n*)([\s\S]*)$/) ?? []; // esc は改行を変えないので、esc の後で頭の改行を切れる
    return rest === "" ? head : `${head}<div class="part${kind}" style="--c:${color}"><div class="tag">${esc(label)}</div>${rest}</div>`;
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
