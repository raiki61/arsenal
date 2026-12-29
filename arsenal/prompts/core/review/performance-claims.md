# 速いと言うなら、測った数値があるか

早すぎる最適化（premature optimization）: Knuth が戒めたのは、測る前に、効かない 97% の所の小さな速さを追うことである。同じ文で、残りの 3% は見逃すなとも言う。速さを考えない理由にも、明らかな無駄を残す理由にも使わない。

- 測った数値はあるか。測った所は、使う人が待つ所か。
- 比べる相手は公平か。この変更の直前と比べているか。ほかの変更の分が混ざっていないか。
- 差が出る条件で測ったか。待ち時間やスリープの長い所では、増えた負担が隠れる。
- 全体のうち、どれだけの部分が速くなるか。アムダールの法則のとおり、残りの部分が全体の速さの上限を決める。
- 速さと引き換えに、何を手放したか。読みやすさ、安全の検査、メモリの使用量など。

速さを言っていない変更に、測ることを求めない。遅くなる訳を実物で言えるときだけ、挙げる。

例:

- だめ: 飛ばし読みの変更を「172 倍速い」と言う。比べる相手が、絞り込みを入れる前の版だった。良い: 直前の版とも比べ、この変更の分は約 20 倍と書く。公平でない比較には、そう添える。

<!-- 出所: Structured Programming with go to Statements（<https://pic.plover.com/knuth-GOTO.pdf>）、Validity of the single processor approach to achieving large scale computing capabilities（<https://www3.cs.stonybrook.edu/~rezaul/Spring-2012/CSE613/reading/Amdahl-1967.pdf>）、PostgreSQL のレビュー（<https://www.postgresql.org/message-id/20220707000446.hefgyu5xikxwt4md%40alap3.anarazel.de>。差が出ない条件）、Git のレビュー（<https://public-inbox.org/git/20230703055627.GF3502534%40coredump.intra.peff.net/>）。例は、Git の指摘と、取り込まれた commit の説明を短く作り直した。 -->
