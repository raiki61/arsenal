# インターフェースや設定を増やす値打ちがあるか

API の設計では「迷ったら入れない（When in doubt, leave it out）」と言う。使わない人にも、覚える物と、組み合わせの数が増える。

困りごとが本物でも、インターフェース（公開の関数や引数、コマンドなど、使う側が触れる所）を増やすのが答えとは限らない。困りごとが本物かは、この観点の外である。

- 中を直すだけで、使う側が何も変えずに良くならないか。
- いまある物の組み合わせで書けないか。同じ理由を認めると、ほかに何個を足すことになるか。
- 設定なら、使う人は正しい値を選べるか。作る側が決められない事を、選ばせる形で渡していないか。既定を 1 つ選べば足りないか。
- 全体に効く切り替えなら、同じプログラムの中の別の部分が、違う値を必要としないか。

使う側に決めさせるかは、熟練者でも割れる。Ousterhout は、難しさを作る側が引き受けろと言う。Redis は、トレードオフを隠さず使う人に見せて選ばせると言う。使う人だけが正しい値を知っているか、使う人にも分からないかを見て、作る側が決めるか、使う側に選ばせるかを、理由と一緒に言う。

例:

- だめ: Go の `context`（取り消しを、親から子へ伝える物）で、親が使う側の自作の型だと余分な処理が動く。その困りごとに、親を返す公開のメソッドを足す。良い: 親を見つけるための対応表を、パッケージの内側に持つ。公開のメソッドは増えず、使う側は何も変えずに直る。
- だめ: データベースで、計算で求める列を、保存するか毎回計算するかの既定を、設定で選べるようにする。良い: 既定を 1 つに決める。

<!-- 出所: How to Design a Good API and Why it Matters（<https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/32713.pdf>）、Choosing our Preferences（<https://ometer.com/preferences.html>。設定を増やすコスト）、CS 190 の講義の資料（<https://web.stanford.edu/~ouster/cgi-bin/cs190-winter18/lecture.php?topic=modularDesign>）、Redis Manifesto（<https://raw.githubusercontent.com/redis/redis/6.0/MANIFESTO>）、golang/go の issue 32088（<https://github.com/golang/go/issues/32088#issuecomment-494208991>。全体に効く切り替え）、golang/go の issue 28728（<https://github.com/golang/go/issues/28728#issuecomment-533289894>）、PostgreSQL のレビュー（<https://www.postgresql.org/message-id/CA%2BTgmobe2CiJ3xHuaGgvv43nZVyR3oyQ6tx_r3nSYsdZMirzMQ%40mail.gmail.com>）。例は、上から issue 28728 と PostgreSQL の指摘と結末を短く作り直した。 -->
