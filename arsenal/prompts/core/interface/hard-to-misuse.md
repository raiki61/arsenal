# 間違えた使い方が、できないか、すぐ分かるか

成功の落とし穴（pit of success）は、使う人が普通に書くだけで正しい使い方に落ちる作り、ポカヨケ（poka-yoke）は、間違いを起こせなくするか、起きたらすぐ分かるようにする仕掛けである。

使う人が、急いでいて説明を読まないとして、いちばんしやすい間違いを書いてみる。

- その間違いは、動かす前に止まるか、動かして初めて分かるか、分からないまま進むか。
- 間違えた書き方が、正しく見えないか。
- 返した物を、渡してはいけない所へ渡せないか。
- よくある間違いなら、説明を足す前に、間違えた書き方のほうを正しく動かせないか。

わざと悪用する相手への守りは、この観点の外である。起きた実例の無い間違いを塞ぐために、普通の使い方を面倒にしない。

例:

- だめ: テストの入口で、結果を渡して終了する呼び出しを使う人に書かせる。忘れると、失敗したテストが成功に見える。良い: フレームワークの側が結果を覚え、書き忘れても正しく終わる。
- だめ: パスワードを伏せた URL を、URL の型で返す。通信にそのまま使えてしまう。良い: 文字列で返し、表示のための物だと分かるようにする。

<!-- 出所: The Pit of Success（<https://learn.microsoft.com/en-us/archive/blogs/brada/the-pit-of-success>）、Mistake Proofing（<https://asq.org/quality-resources/mistake-proofing>）、How Do I Make This Hard to Misuse?（<https://ozlabs.org/~rusty/index.cgi/tech/2008-03-30.html>）、golang/go の issue 34129（<https://github.com/golang/go/issues/34129#issuecomment-531011027>）、golang/go の issue 34855（<https://github.com/golang/go/issues/34855#issuecomment-544712101>）。例は、上から issue 34129 と issue 34855 の指摘と直しを短く作り直した。 -->
