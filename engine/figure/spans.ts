// 流れの図の、AI に渡る文の範囲。AI のノードの文（systemPrompt と prompt）の 1 本を、出どころごとの範囲に分け（spans）、範囲ごとに印を付けた HTML にする（render）。
// 範囲のデータと、その見た目を、別の関数に分けて持つ。配置の道具（elkjs）を読み込まないので、テストから単独で呼べる。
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
// 文を、$ の記号とそのほかの字に切る。偶数番めが字、奇数番めが記号。
const tokens = (template: string) => template.split(/(\$[A-Za-z_][\w-]*(?:\.[\w-]+)*)/);
// template が指している、つなぐコードの出力の欄の名前。
export const fields = (template: string, output: string): string[] => tokens(template).flatMap((part, i) => (i % 2 === 1 && part.startsWith(output) ? [part.slice(output.length)] : []));

export function spans(template: string, output: string, listed: (field: string) => string[] | undefined, assembled: (field: string, paths: string[]) => string | undefined): Span[] {
  const out: Span[] = [];
  for (const [i, part] of tokens(template).entries()) {
    if (part === "") continue;
    if (i % 2 === 0) out.push({ from: "step", text: part });
    else if (!part.startsWith(output)) out.push({ from: "input", text: part });
    else out.push(...materials(part.slice(output.length), part, listed, assembled));
  }
  return out;
}

// つなぐコードの出力の 1 欄を、部品ごとの範囲に分ける。壊れた配線を、範囲でそれらしく見せないように、欄が無いとき、出力が返らないとき、範囲の字をつないでも全体と合わないときは止める。
// 見分けられない物: つなぐコードが、部品 1 つの前後にも字を足す場合（部品だけで動かした出力に、その字も入る）。足さないことは、組み立ての仕様の 3 章と、つなぐコードのテストが持つ。
function materials(field: string, symbol: string, listed: (field: string) => string[] | undefined, assembled: (field: string, paths: string[]) => string | undefined): Span[] {
  const paths = listed(field);
  if (paths === undefined) throw new Error(`${symbol} の欄 ${field} が、with: に無い`);
  const run = (some: string[]) => {
    const text = assembled(field, some);
    if (text === undefined) throw new Error(`${symbol} の欄 ${field} を、つなぐコードが返さない`);
    return text;
  };
  const whole = run(paths);
  const out: Span[] = [];
  let done = "";
  for (const [i, path] of paths.entries()) {
    const upto = run(paths.slice(0, i + 1));
    const alone = run([path]);
    const added = upto.slice(done.length);
    if (!upto.startsWith(done) || !added.endsWith(alone)) throw new Error(`つなぐコードの ${field} が、部品を後ろへ足す形でない（${path}）`);
    const join = added.slice(0, added.length - alone.length);
    if (join !== "") out.push({ from: "join", text: join });
    out.push({ from: "material", path, text: alone });
    done = upto;
  }
  if (out.map((span) => span.text).join("") !== whole) throw new Error(`つなぐコードの ${field} が、部品ごとの範囲をつないだ物と合わない`);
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
