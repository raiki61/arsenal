// 流れの図の、AI に渡る文の範囲。AI のノードの文の 1 本を、出どころごとの範囲に分け（spans）、範囲ごとに印を付けた HTML にする（render）。
// 配置の道具（elkjs）を読み込まないので、テストから単独で呼べる。
// 部品の範囲は、組み立てのコード（engine/assemble/assemble.ts の parts）が返す物をそのまま受ける。つなぎ方は、ここに写さない。
// 外す条件: AI に渡る文を出どころごとの範囲に分ける物が要らなくなったとき（ここを読み込む物が無くなったとき）。

// 範囲 1 つ。text を順につなぐと、AI に渡る文（動かすときに入る値は、$ の記号のまま）と一字も違わない。
export type Span =
  | { from: "material"; path: string; text: string } // 部品。path は、with: に書いた部品の名前（arsenal/prompts/ からのパス）
  | { from: "join"; text: string } // 部品の間の、組み立てのコードが挟んだ字
  | { from: "step"; text: string } // ステップの YAML が直に書いた字
  | { from: "workflow"; text: string } // ワークフローの YAML が、ステップの入力に渡す値として書いた字
  | { from: "input"; text: string; within: "step" | "workflow" }; // 動かすときに入る値の記号（$<ノードの id>.output など）。within は、その記号を書いた YAML

export const esc = (body: string) => body.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

// 文を、$ の記号（Archon が動かすときに値を入れる記号。$INPUTS.<名前>、$<ノード>.output.<欄>、$ARTIFACTS_DIR など）とそのほかの字に切る。偶数番めが字、奇数番めが記号。
const tokens = (template: string) => template.split(/(\$[A-Za-z_][\w-]*(?:\.[\w-]+)*)/);
// path は、出力の中の欄の道（欄の無い記号は、空の並び）。
// prev は、繰り返しの中で、前の回の同じ繰り返しのノードの出力を指す記号（$LOOP_PREV.<ノード>.output…。Archon の文書 guides/loop-nodes.md の「Cross-iteration references」）。
type Ref = { ref: string; input?: string } | { ref: string; node: string; path: string[]; prev?: true };
const read = (ref: string): Ref => {
  const input = ref.match(/^\$INPUTS\.([\w-]+)$/)?.[1];
  if (input !== undefined) return { ref, input };
  const [, prev, node, path = ""] = ref.match(/^\$(LOOP_PREV\.)?([\w-]+)\.output((?:\.[\w-]+)*)$/) ?? [];
  return node === undefined ? { ref } : { ref, node, path: path.split(".").slice(1), ...(prev === undefined ? {} : { prev: true as const }) };
};
// 前の回を指す記号は、組み立てのコードの出力でないので除く。
const fieldOf = (at: Ref, node: string) => ("node" in at && at.prev === undefined && at.node === node && at.path.length > 0 ? at.path.join(".") : undefined);

// 文を、書いた YAML ごとの字と、記号に分ける（部品の範囲には、まだ分けない）。
// passed は、ワークフローの YAML が、ステップの入力に渡す値を引く。渡していれば、記号の代わりにその値を出す（値の中の記号は、動かすときに入る値なので、記号のまま）。
export type Layer = Extract<Span, { from: "step" | "workflow" }> | (Extract<Span, { from: "input" }> & { at: Ref });
export function layers(template: string, passed: (name: string) => string | undefined): Layer[] {
  const out: Layer[] = [];
  for (const [i, part] of tokens(template).entries()) {
    if (part === "") continue;
    if (i % 2 === 0) {
      out.push({ from: "step", text: part });
      continue;
    }
    const at = read(part);
    const value = "node" in at || at.input === undefined ? undefined : passed(at.input);
    if (value !== undefined) out.push(...passedLayers(value));
    else out.push({ from: "input", text: part, within: "step", at });
  }
  return out;
}
function passedLayers(value: string): Layer[] {
  const out: Layer[] = [];
  for (const [k, piece] of tokens(value).entries()) if (piece !== "") out.push(k % 2 === 0 ? { from: "workflow", text: piece } : { from: "input", text: piece, within: "workflow", at: read(piece) });
  return out;
}
// node は、部品をつなぐノードの id。
export const fields = (template: string, node: string): string[] => layers(template, () => undefined).flatMap((layer) => (layer.from === "input" ? (fieldOf(layer.at, node) ?? []) : []));
// ステップの文の中の、組み立てのコードの出力を指す記号だけを、部品ごとの範囲に替える（ワークフローが渡す値の中の同じ名前は、別のノードを指す）。node は、部品をつなぐノードの id。
// 壊れた配線を、範囲でそれらしく見せないように、組み立てのコードが返さない欄を指す記号では止める。
export function spans(template: string, node: string, parts: (field: string) => { path?: string; text: string }[] | undefined, passed: (name: string) => string | undefined): Span[] {
  return layers(template, passed).flatMap((layer): Span[] => {
    if (layer.from !== "input") return [layer];
    const { at, ...span } = layer;
    const field = span.within === "step" ? fieldOf(at, node) : undefined;
    if (field === undefined) return [span];
    const found = parts(field);
    if (found === undefined) throw new Error(`${span.text} の欄 ${field} を、組み立てのコードが返さない`);
    return found.map(({ path, text }) => (path === undefined ? { from: "join", text } : { from: "material", path, text }));
  });
}

// ステップの字と、ワークフローが渡す値は、それぞれ続く分を 1 つの入れ物にする。
// 字は 1 字も落とさない。入れ物の頭の改行と、部品の間のつなぎの字は、入れ物の外にそのまま出す（空きの行として見える）。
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
    pending += span.from === "input" ? `<mark title="filled in at run time">${esc(span.text)}</mark>` : esc(span.text);
  }
  flush();
  return out.join("");
}
