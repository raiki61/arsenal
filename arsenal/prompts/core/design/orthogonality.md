# 別々の事を、1 つに縛っていないか

直交性（orthogonality）は、1 つを変えても、ほかが変わらないことである。仕組みと方針の分離（separation of mechanism and policy）は、何ができるかと、いつどう使うかを別に持つことである。

- 片方だけ欲しい人は、どうすればよいか。その人を 1 人、実際に思い浮かべる。
- 1 つのフラグ、引数、設定が、2 つの事を同時に決めていないか。
- できる事を持つ部分の中に、いつ使うかの判断が埋まっていないか。
- 人が打つ書き方と、プログラムどうしの通信の取り決めのように、変わる頻度が違う物が、同じ形を使っていないか。

いつも一緒に変わり、片方だけ欲しい人もいない物は、分けない。1 つの値がどちらの意味かを、受け取った側が見分けられない所は、この観点の外である。

例:

- だめ: エラーの発生場所を記録する関数が、環境変数を見て、記録するかを決める。環境変数が無いと、どうしても記録が取れない。良い: いつも記録する関数と、環境変数に従う関数を分ける。

<!-- 出所: Orthogonality and the DRY Principle（<https://www.artima.com/articles/orthogonality-and-the-dry-principle>）、The Art of Unix Programming の Compactness and Orthogonality（<http://www.catb.org/~esr/writings/taoup/html/ch04s02.html>）、同じ本の Rule of Separation（<http://www.catb.org/~esr/writings/taoup/html/ch01s06.html>）、Git のレビュー（<https://public-inbox.org/git/xmqq8tbaazx9.fsf%40gitster-ct.c.googlers.com/>。人の書き方とプログラムどうしの取り決め）、rust-lang/rfcs の PR 2504（<https://github.com/rust-lang/rfcs/pull/2504#discussion_r203781503>）。例は、PR 2504 の指摘と直しを短く作り直した。 -->
