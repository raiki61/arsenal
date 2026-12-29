# コードから読み取れない訳が、直す人の目に入る所にあるか

コメントに書くのは「何を」でなく「なぜ」である、と広く言われる。次に直す人が、この形を見て「なぜ」と思う所と、善意で直して壊しそうな所を探す。

- ふつうと違う形、わざと無い物、順番に意味のある所に、訳があるか。
- 正しいと言うコメントが、なぜ正しいかまで言っているか。「条件が保証している」だけでは、条件を変えてよいかが分からない。
- 訳は、要る人が見る所にあるか。使う人の落とし穴は、変更の説明でなく、呼ぶ口の説明に置く。一部だけに書いた注意は、ほかは安全だと読まれる。
- 前からそうしていなかった事を変えるなら、しなかった訳を調べて書いたか。

コードを読めば分かる事を言い直すコメントは、足りない物に数えない。

関数の中に「何をしているか」を書くかは、熟練者でも割れる。Google のレビューの手引きは、書かずにコードを分かりやすくしろと言う。Redis の作者は、読む人の道案内として多く書く。周りのコードがどちらかを見て、どちらを採るかを訳と一緒に言う。

例:

- だめ: PHP の拡張子の一覧が `php5` から `php7` へ飛んでいて、何も書いていない。良い: PHP 6 は出ていないというコメントと、出典の URL を添える。
- だめ: 前からある危なさの注意を、新しいオプションの説明にだけ書く。良い: 道具全体の説明に書く。

<!-- 出所: Google の What to look for in a code review（<https://google.github.io/eng-practices/review/reviewer/looking-for.html>）、Writing system software: code comments（<https://antirez.com/news/124>）、rust-lang/rust の PR 73555（<https://github.com/rust-lang/rust/pull/73555#discussion_r446425559>。なぜ正しいか）、Git のレビュー（<https://public-inbox.org/git/20230703055627.GF3502534%40coredump.intra.peff.net/>。呼ぶ口の説明）、golang/go の issue 33097（<https://github.com/golang/go/issues/33097#issuecomment-511970928>。しなかった訳）、BurntSushi/ripgrep の PR 2263（<https://github.com/BurntSushi/ripgrep/pull/2263#discussion_r923288725>）、Git のレビュー（<https://public-inbox.org/git/xmqq7dg0oxdm.fsf%40gitster.g/>）。例は、上から PR 2263 と Git の 2 つ目の指摘と直しを短く作り直した。 -->
