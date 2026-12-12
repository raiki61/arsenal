# 「無い」という指摘の根拠

「書いていない」「使っていない」「つながっていない」のような、物が無いことを言う指摘は、在るはずの所を全部探してから出す。1 回の字の検索で当たらなかったことは、無いことの根拠にならない。書き方が違う、別のファイルから読む、動いた時に作られる、などで、在っても当たらないためである。

- 探す所の例: 設定の値なら、README、設定の見本のファイル、配備の定義、コメント、それを読む関数を呼ぶ所の全部。依存なら、使っている別の物が要求として持っていないか。
- 無いことを指摘にしてよいのは、元の要求か、すでにある公開の約束が、それが在ることを求めていて、通りうる道を全部探したときだけである。1 つの行を指せないときは、行を作らずに、探した範囲を根拠に書く。
- 探し切れなかったときは、指摘にせず、確かめていない範囲として残す。記憶、検索の外れ、本物の道を通らない差し替え、キャッシュや飛ばしで対象が動かなかった結果は、決め手にならない。

<!-- 出所: takt の Review Policy の Finding Decision Invariants と Fact-Checking（<https://github.com/nrslib/takt/blob/main/builtins/en/facets/partials/policies/review-common.md>）、takt の findings-handling（<https://github.com/nrslib/takt/blob/main/builtins/en/workflows/rules/findings-handling.md>） -->
