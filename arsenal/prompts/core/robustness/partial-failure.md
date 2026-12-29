# 途中で止まり、もう一度動いたらどうなるか

部分的な失敗（partial failure）は、いくつかの部分のうち一部だけが失敗し、ほかは進んだ状態である。冪等（idempotent）は、同じリクエストを何度送っても、意図した効果が 1 回と同じことである。

状態を 2 つ以上書き換える所を選び、1 つ書くごとに、そこで止まったと考える。

- 残った状態は、次に読む者にとって正しいか。
- していない事を、した事として記録していないか。処理を飛ばした経路と早期リターンの経路でも、印、件数、位置を書き換えていないか。
- 返した結果と、残った状態が食い違わないか。
- やり直したとき、続きから進むか、二重に行うか、何もできなくなるか。

1 つの操作にまとまっていて、途中の状態を誰も見ないなら、挙げない。片付けを誰がするかは、この観点の外である。

例:

- だめ: ダイレクト I/O で書いた 4096 バイトの後、残りの書き込みを確かめられず、4096 を返すのに、ファイルの位置は残りの分も進めたままにする。良い: 返す数に合わせて、位置を戻す。

<!-- 出所: A Note on Distributed Computing（<https://sites.cc.gatech.edu/classes/AY2010/cs4210_fall/papers/smli_tr-94-29.pdf>）、RFC 9110 の Idempotent Methods（<https://www.rfc-editor.org/rfc/rfc9110.html#name-idempotent-methods>）、Linux の割り込みのレビュー（<https://lore.kernel.org/r/873675870n.fsf@nanos.tec.linutronix.de>。していない事の記録）、Linux の書き込みのレビュー（<https://lore.kernel.org/r/20230827194122.GA325446@ZenIV>）、直った後の fs/libfs.c（<https://github.com/torvalds/linux/blob/v6.6/fs/libfs.c>）。部分的な失敗の原典は分散システムについての物で、1 つのプロセスの中にも当てたのはここである。例は、Linux の書き込みの指摘と直しを短く作り直した。lore.kernel.org のページは自動アクセスを拒否するので開かず、配られているメールの写しで確かめた。 -->
