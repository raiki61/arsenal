# 手本として写されても困らないか

割れ窓（broken windows）は、直さない小さな傷が、次の傷を呼ぶというたとえである。カーゴカルト（cargo cult）は、訳を知らずに形だけをまねることである。人も AI も、近くのコードを手本にするので、変更が足した形は写される。

- 次の人がこの形を写したとき、写した先でも正しいか。ここでだけ成り立つ条件（サブシェルの中であること、順番、前提）に頼っていないか。
- 頼っているなら、写す人の目に入る所に、その条件が書いてあるか。
- やめたいと決めている物に、使う人をもう 1 人増やしていないか。
- 変更が写した元は、手本にしてよい物か。まだ直していない古い形ではないか。

小さな傷をどれでも直せという意味には使わない。割れ窓は、もとは町の治安の説で、その当否は争われている。挙げるのは、写された先で何が壊れるかを言える所だけである。

例:

- だめ: テストの準備の処理で、失敗を `exit 1` で知らせる。そこはサブシェルの中なので動くが、サブシェルを使わない普通のテストに写すと、テスト全体が終わる。良い: どこに写しても正しい抜け方を、テストの書き方の文書に書く。

<!-- 出所: Don't Live with Broken Windows（<https://www.artima.com/articles/dont-live-with-broken-windows>）、Cargo Cult Science（<https://calteches.library.caltech.edu/51/2/CargoCult.htm>）、Linux のレビュー（<https://lore.kernel.org/r/20190613072841.GA7996@infradead.org>。使う人を増やす事。書いた側は反論した）、Git のレビュー（<https://public-inbox.org/git/20200325061102.GD651138%40coredump.intra.peff.net/>。古い形を写す事）、Git のレビュー（<https://public-inbox.org/git/20200326083519.GD2200716%40coredump.intra.peff.net/>）、Git の t/README（<https://github.com/git/git/blob/v2.42.0/t/README>）。例は、Git の 2 つ目の指摘と、その後に t/README に足された書き方を短く作り直した。lore.kernel.org のページは自動取得を拒否するので開かず、配られているメールの写しで確かめた。 -->
