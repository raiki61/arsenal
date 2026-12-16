// 文書の目 3 つの出力を、1 つの値にまとめて返す（{ docs, first_read, conventions }。どれも目の形の値のまま）。受け取るのは、文書の目の出力（INPUTS_DOCS）と、初見の読みをまとめる目の出力（INPUTS_FIRST_READ）と、慣習の目の出力（INPUTS_CONVENTIONS）で、どれも JSON の字。
// ワークフローを呼ぶ側が読めるのは、呼んだワークフローの returns の出力 1 つだけなので（Archon の文書 reference/workflow-language.md の「Launching a Separate Governed Run with workflow:」）、目ごとの出力を、欄で読める 1 つの値にする。中身は変えない。
// どれかが JSON の字でなければ、失敗させる。読めない値を黙って落とすと、目が見た物が消えるため（方式設計書の「設計の考え方」の 3）。
// 受け取る名前を、環境変数の INPUTS_ の全部から拾わずに並べるのは、Archon が、ワークフローの入力も同じ頭の名前でスクリプトに渡すため（組み立ての仕様の「ステップの型」）。
// 足した訳: 文書のレビューを 1 つのワークフローにまとめ、変更のレビューがそれを呼ぶとき、目ごとの出力を呼ぶ側へ渡すため（issue #222）。外す条件: 呼ぶ側が、呼んだワークフローの中の段の出力を読めるようになったとき。
const read = (name: string) => {
  const text = process.env[name] ?? "";
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error(`bundle-lenses: ${name} is not JSON: ${text.slice(0, 80)}`);
  }
};
const bundled = { docs: read("INPUTS_DOCS"), first_read: read("INPUTS_FIRST_READ"), conventions: read("INPUTS_CONVENTIONS") };
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify(bundled));
