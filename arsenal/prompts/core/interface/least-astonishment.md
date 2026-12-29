# 名前と形だけを見た人の予想が、当たるか

驚き最小の原則（Principle of Least Astonishment）: インターフェース（公開の関数や引数、コマンドなど、使う側が触れる所）の作りでは、使う人がいちばん驚かない動きを選ぶ。

説明を読まずに、名前、引数、戻り値だけを見て、何が起きるかを先に書き出す。その後で実際の動きと比べる。

- 予想と違う動きはどれか。名前が中身より大きな事か、小さな事を言っていないか。
- 隣にある似た物と、名前、引数の順、失敗の返し方がそろっているか。違うなら、違う訳が書いてあるか。
- 同じ言葉が、使う人の周りで別の意味に使われていないか。
- 名前の違いが、動きの違いを伝えているか。

「驚かない」は、誰が使うかで変わる。Rust の指針は読み取りの関数に `get_` を付けず、Java の授業では付けないことを悪い例に挙げる。自分が驚いたことだけを根拠にせず、そのインターフェースを使う人たちの慣習を挙げる。

例:

- だめ: `Delete` のある表に、値を返して消す `Remove` を足す。2 つの違いが名前から分からない。良い: `LoadAndDelete`。
- だめ: テストが終わってから動く後始末を、`Defer` と名付ける。その言語の `defer` は、呼んだ関数の終わりに動く。良い: `Cleanup`。

<!-- 出所: The Art of Unix Programming の Rule of Least Surprise（<http://www.catb.org/~esr/writings/taoup/html/ch01s06.html>）、The Philosophy of Ruby（<https://www.artima.com/articles/the-philosophy-of-ruby>。誰の驚きかで変わる事）、Rust API Guidelines の Naming（<https://rust-lang.github.io/api-guidelines/naming.html>）、CS 190 の講義の資料（<https://web.stanford.edu/~ouster/cgi-bin/cs190-winter18/lecture.php?topic=raftReview2>）、golang/go の issue 33762（<https://github.com/golang/go/issues/33762#issuecomment-535130194>）、golang/go の issue 32111（<https://github.com/golang/go/issues/32111#issuecomment-530999456>）。例は、上から issue 33762 と issue 32111 の指摘と直しを短く作り直した。 -->
