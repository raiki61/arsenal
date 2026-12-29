# 後から広げられる形で始めているか

戻れない扉（one-way door）は、通ると元に戻せない決定、戻れる扉（two-way door）は、だめなら戻せる決定である。外に公開するインターフェース（公開の関数や引数、コマンドなど、使う側が触れる所）では、たいてい、足すことと緩めることが戻れる扉で、消すことと締めることが戻れない扉になる。

- 決めきれない使い方を、受け付けていないか。断っておけば、要る人が出たときに緩められる。
- 次に来ると分かっている変更を、この形が塞がないか。2 つ目、3 つ目の情報を足す日に、どこへどう並べるかを言えるか。名前の付いていない値を並べた形は、足すと、読む側がどれがどれかを見分けられなくなる。
- 足りないか余計だったとき、直せるのは誰か。使う側で足せる物は後でよい。使う側では足せない物と外せない物は、作る側が先に決める。

戻せる決定にまで、この用心は要らない。

先の事に備えるかは、熟練者でも割れる。Google のレビューの手引きは、先の推測に備えず、いまの問題だけを解けと言う。Linux のシステムコールの手引きは、拡張の手段を初めから用意しろと言う。どちらを採るかを、後で直せるかの訳と一緒に言う。

例:

- だめ: 通信で欲しいブランチの名前を渡すとき、`*` を途中にも書けるパターンを受け付ける。良い: 前方一致だけを受け付ける。
- だめ: 公開するエラーの型を、中身の無い、誰でも作れる構造体にする。良い: 非公開のフィールドを 1 つ持たせ、後で中身を足せるようにする。

<!-- 出所: Amazon の 2015 年の株主への手紙（<https://s2.q4cdn.com/299287126/files/doc_financials/annual/2015-Letter-to-Shareholders.PDF>）、Google の What to look for in a code review（<https://google.github.io/eng-practices/review/reviewer/looking-for.html>）、Linux の Adding a New System Call（<https://docs.kernel.org/process/adding-syscalls.html>）、Git のレビュー（<https://public-inbox.org/git/20180303044338.GD27689%40sigill.intra.peff.net/>）、Git のレビュー（<https://public-inbox.org/git/xmqqfslt44di.fsf@gitster.g/>。名前の付いていない値を足す事）、rust-lang/rust の PR 94984（<https://github.com/rust-lang/rust/pull/94984#discussion_r827856953>）。扉の呼び名は決定一般についての物で、インターフェースの足し引きに当てたのはここである。例は、上から Git の 1 つ目と PR 94984 の指摘と直しを短く作り直した。 -->
