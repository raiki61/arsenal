# 違う事を、同じ値にまとめていないか

半述語問題（semipredicate problem）: 失敗や「無い」を、正しい結果にもなりうる値で返すと、受け取った側が見分けられない。`-1`、空文字、`0` のような番兵の値（in-band signaling）で起きやすい。

- 「無い」「空」「失敗」「まだ」を、受け取った側が見分けられるか。
- 特別な値に、隠れた意味が無いか。その値を、文字どおりの意味で使いたい人はいないか。
- 同じフィールドやフラグを、2 つの用が別の意味で使っていないか。
- エラーをまとめるか言い換えるときに、どこで何が起きたかが消えないか。

番兵の値が、正しい結果には決して現れず、その言語や環境の慣習でもあるなら、それだけでは問題に挙げない。違いを使う人がいない区別まで、分けさせない。見分けられる値で返しているのに、受け取った側が知らせない所は、この観点の外である。

例:

- だめ: 名前付きの部分が一致しなかったとき、空文字を返す。空文字に一致した場合と見分けられない。良い: 一致しなかったことを、値の無い型（`Option`）で返す。
- だめ: たどる深さの上限 `0` を「上限なし」とする。良い: 上限を、無いこともある値にする。`0` は、文字どおり「このフォルダだけ」になる。

<!-- 出所: Go Code Review Comments の In-Band Errors（<https://go.dev/wiki/CodeReviewComments>）、Semipredicate problem（<https://en.wikipedia.org/wiki/Semipredicate_problem>。名前の意味の確かめに使った。名付けた原典は開けていない）、rust-lang/regex の PR 47（<https://github.com/rust-lang/regex/pull/47#discussion_r25574351>）、BurntSushi/ripgrep の PR 111（<https://github.com/BurntSushi/ripgrep/pull/111#discussion_r80668443>）。例は、上から PR 47 と PR 111 の指摘と直しを短く作り直した。 -->
