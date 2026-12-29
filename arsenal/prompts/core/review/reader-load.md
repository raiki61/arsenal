# 初めて読む人が、上から順に読んで分かるか

認知負荷（cognitive load）、つまり、読む人が一度に頭に置く物の量で見る。書いた順でも、差分の小ささでもなく、出来上がったコードを初めて読む人の順で読む。

- 本筋を追う間に、覚えておく条件、変数、入れ子はいくつか。例外の場合を先に片付けて抜ければ、本筋がまっすぐにならないか。
- 値を返すだけに見える式の中で、式の外の状態を書き換えていないか。
- 差分を小さくするために、出来上がりが読みにくくなっていないか。
- どこで読み返したか。読み返した行と、取り違えた読み方を書く。

「読みにくい」とだけ言うのは、挙げたことにならない。行数や入れ子の数だけでも決めない。

例:

- だめ: 最初の 1 つが取れたときの処理を、`if` の中に丸ごと入れる。良い: 取れなければ先に抜け、本体を入れ子にしない。

<!-- 出所: Go Code Review Comments の Indent Error Flow（<https://go.dev/wiki/CodeReviewComments>）、Cognitive Complexity（<https://www.sonarsource.com/docs/CognitiveComplexity.pdf>。読みにくさを数で測る試み）、rust-lang/regex の PR 614（<https://github.com/rust-lang/regex/pull/614#discussion_r321396863>。式の中の書き換え）、Git のレビュー（<https://public-inbox.org/git/xmqqsh9jfsjd.fsf%40gitster-ct.c.googlers.com/>。小さい差分と読みやすさ）、BurntSushi/ripgrep の PR 2351（<https://github.com/BurntSushi/ripgrep/pull/2351#discussion_r1021502955>）。例は、PR 2351 の指摘と直しを短く作り直した。 -->
