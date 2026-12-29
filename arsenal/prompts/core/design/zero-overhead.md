# 使わない人に、費用を払わせていないか

ゼロオーバーヘッドの原則（zero-overhead principle）: 使わない物には、払わない。C++ の設計の原則で、ここでは機能一般に当てる。

- 足した処理は、何回通る所にあるか。使うのは何か所で、払うのは何か所か。
- 頼んでいない人も、時間、メモリ、待ち時間、ログの量、依存を払わないか。
- 引数や型が、呼ぶ側に、要らない下調べを強いていないか。

直し方は、頼んだときだけ払う形にすることである。全員が払う量が、測っても見えないほど小さいなら、その量は、分ける理由にならない。分ける手間のほうが大きければ、分けずに残してよい。

例:

- だめ: 並べ替えの機能のために、いつも全部のパスを集めてから処理する。並べ替えを頼んでいない人も、時間とメモリを使い、最初の結果を待つ。良い: 並べ替えを頼まれたときだけ集める。

<!-- 出所: Foundations of C++（<https://www.stroustrup.com/ETAPS-corrected-draft.pdf>）、BurntSushi/ripgrep の PR 385（<https://github.com/BurntSushi/ripgrep/pull/385#discussion_r103438554>。引数の型が強いる下調べ）、Linux のレビュー（<https://lore.kernel.org/r/87o7wtqj0n.ffs@tglx>。使う所と払う所の数。ページは自動取得を拒否するので開かず、配られているメールの写しで確かめた）、BurntSushi/ripgrep の PR 2361（<https://github.com/BurntSushi/ripgrep/pull/2361#discussion_r1035185759>）。例は、PR 2361 の指摘と直しを短く作り直した。 -->
