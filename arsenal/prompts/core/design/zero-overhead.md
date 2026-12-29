# 使わない人に、費用を払わせていないか

ゼロオーバーヘッドの原則（zero-overhead principle）: 使わない物には、払わない。C++ の設計の原則で、ここでは機能一般に当てる。

- 足した処理は、何回通る所にあるか。使うのは何か所で、払うのは何か所か。
- 頼んでいない人も、時間、記憶、待ち、記録の量、依存を払わないか。
- 引数や型が、呼ぶ側に、要らない下調べを強いていないか。
- 安く見える名前の裏で、重い事をしていないか。

直し方は、頼んだときだけ払う形にすることである。全員が払う量が測っても見えないなら、量は訳にせず、それを分ける手間と比べる。

例:

- だめ: 並べ替えの機能のために、いつも全部の道筋を集めてから回す。並べ替えを頼んでいない人も、時間と記憶を払い、最初の結果を待つ。良い: 並べ替えを頼まれたときだけ集める。

<!-- 出所: Foundations of C++（<https://www.stroustrup.com/ETAPS-corrected-draft.pdf>）、BurntSushi/ripgrep の PR 385（<https://github.com/BurntSushi/ripgrep/pull/385#discussion_r103438554>。引数の型が強いる下調べ）、Linux のレビュー（<https://lore.kernel.org/r/87o7wtqj0n.ffs@tglx>。使う所と払う所の数。頁は機械の読み取りを断るので開かず、配られているメールの写しで確かめた）、BurntSushi/ripgrep の PR 2361（<https://github.com/BurntSushi/ripgrep/pull/2361#discussion_r1035185759>）。例は、PR 2361 の指摘と直しを短く作り直した。 -->
