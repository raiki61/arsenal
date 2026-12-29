# 片付ける責任の持ち主が、1 人に決まっているか

所有権（ownership）は、物を片付ける責任をどの時点でも 1 人が持つ考え、構造化された並行性（structured concurrency）は、始めた処理が、始めた側の範囲を出る前に終わる作りである。

開く、取る、始める、登録する所ごとに、終わりまで追う。

- 誰が片付けるか。成功したとき、失敗したとき、途中でやめたときのそれぞれで、名指しできるか。
- 2 人が片付けないか。誰も片付けない経路は無いか。
- 持ち主が替わるのはどの行か。替わる前と後の失敗で、片付ける人が正しく入れ替わるか。
- バックグラウンドで始めた処理は、いつ終わるか。その失敗は、誰に届くか。

プロセスと同じだけ生きると決めた物は、そう書いてあれば、終わりが無くても挙げない。

例:

- だめ: 閉じる処理が自動でマウントを外す作りなのに、開くのに失敗したら、呼ぶ側も外す。失敗時の経路に、持ち主が 2 人いる。良い: 開けた後で「閉じるときに外す」印を付ける。印の前は呼ぶ側、印の後は閉じる処理だけが外す。

<!-- 出所: Notes on structured concurrency, or: Go statement considered harmful（<https://vorpus.org/blog/notes-on-structured-concurrency-or-go-statement-considered-harmful/>）、The Rust Programming Language の What Is Ownership?（<https://doc.rust-lang.org/book/ch04-01-what-is-ownership.html>）、Linux のマウントのレビュー（<https://lore.kernel.org/r/20180601015255.GP30522@ZenIV.linux.org.uk>）、直った後の fs/namespace.c（<https://github.com/torvalds/linux/blob/v5.2/fs/namespace.c>）。例は、Linux の指摘と、直った後のコードを短く作り直した。lore.kernel.org のページは自動アクセスを拒否するので開かず、配られているメールの写しで確かめた。 -->
