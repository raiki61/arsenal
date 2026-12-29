# 依存先の先行きは大丈夫か

依存を足すのは、作る手間を、知らない人に任せることである。その人の失敗と、やめる時期も一緒に引き受ける。

- 保守されているか。直しが入る間隔、返答の無い issue、ドキュメントが消えていないかを見る。動きが無くても、完成していて直す所が無い物もある。
- ほかの大口の利用者は、使い続けているか、離れているか。
- 本番で止まったとき、自分でその中を読んで直せるか。
- 相手の次の版で変わりうる、互換性の保証が無い内部実装に頼っていないか。
- やめることになったら、何か所を直すか。相手の事を知る所を、1 か所にまとめてあるか。

頼るか、自分で書くかは、熟練者でも割れる。Go の格言は、少しの依存より少し写すほうがよいと言う。Linux は、同じコードを方々に写す値打ちは無いと言う。写す量と、替えられる見込みを見て、どちらを採るかを訳と一緒に言う。

<!-- 出所: Our Software Dependency Problem（<https://research.swtch.com/deps>）、Go Proverbs（<https://go-proverbs.github.io/>）、Linux の Getting the code right（<https://docs.kernel.org/process/4.Coding.html>）、PostgreSQL のレビュー（<https://www.postgresql.org/message-id/20220126235939.i2r3dlqrouz2ohga%40alap3.anarazel.de>。消えていくドキュメント）、PostgreSQL のレビュー（<https://www.postgresql.org/message-id/CA%2BTgmoa065y_UnXeff4AjL7H0tqzs4fw2Z5LSjvgAMvb8OxVHA%40mail.gmail.com>。離れていく利用者）、Git のレビュー（<https://public-inbox.org/git/YTkPfyAYTU4ZgRgb%40coredump.intra.peff.net/>。内部実装への依存）。例を載せないのは、集めた指摘の中に、直しが入ったと確かめられた物が無かったため。 -->
