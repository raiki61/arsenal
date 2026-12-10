// ページ 1 枚の HTML（html）を、そこから読むスクリプトと CSS（script の src と link の href）を中に入れた 1 枚にまとめる。node_modules も、書き込める置き場も要らない（ファイルに書かない）。
// entry は、その HTML を置いたことにする場所で、読むファイルの相対パスは、ここから引く。読むファイルは、ブラウザの中で動く物だけにする。
// まとめるのは Bun（.bun-version）で、版を上げると、まとめた字が変わる。まとめた物は、git に入れない物（作り直す物）にだけ使う。
// minify の whitespace は外さない: 外すと、まとめた物にソースのファイルの場所が注記で残り、使う人のホームのパスが出る。
// 入れた日: 2026-12-11（流れの図の figure.ts から出した）
// 外す条件: これを呼ぶ物が無くなったとき。
export async function onePage(entry: string, html: string): Promise<string> {
  const built = await Bun.build({ entrypoints: [entry], files: { [entry]: html }, compile: true, target: "browser", minify: { whitespace: true } });
  const [out] = built.outputs;
  if (out === undefined) throw new Error(`bundling ${entry} gave no output`);
  return out.text();
}
