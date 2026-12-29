# 同じ直しが要る仲間が、残っていないか

変種の分析（variant analysis）は、見つかった脆弱性を種にして、似た問題をほかの所から探す進め方である。脆弱性に限らず、どの直しにも同じように当てる。

- 直した所の、間違いの形を 1 文で言う。名前ではなく、「この型にフィールドを足したのに、比べる関数が見ていない」のような形で言う。
- その形になりうる所を探す。同じ型や関数を使う所、コピーして作った隣の物、同じ一覧に並ぶほかの項目、対になる処理（書くと読む、開くと閉じる）。
- 前にあった似た変更と、触った所を比べる。今回だけ触っていない所は、書き漏らしかもしれない。
- 仲間から外した所には、外した訳があるか。

形が似ているだけで、同じ間違いが起きない所は挙げない。名前を替えた物の古い名前が残る所は、この観点の外である。

例:

- だめ: 整数の型ごとに並べた変換の一覧に、`usize` と `isize` の分が無い。良い: 2 行を足す。わざと外したのなら、訳をコメントに書く。

<!-- 出所: About CodeQL の About variant analysis（<https://codeql.github.com/docs/codeql-overview/about-codeql/>）、PostgreSQL のレビュー（<https://www.postgresql.org/message-id/23553.1564335427%40sss.pgh.pa.us>。足したフィールドと比較する関数）、PostgreSQL のレビュー（<https://www.postgresql.org/message-id/1657686.1596155557%40sss.pgh.pa.us>。似た変更との比較）、rust-lang/rust の PR 72717（<https://github.com/rust-lang/rust/pull/72717#discussion_r436462487>）。例は、PR 72717 の指摘と直しを短く作り直した。 -->
