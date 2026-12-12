# 回をまたいで、指摘を同じ物と数える条件

直してはレビューする繰り返しで、前の回の指摘と今の回の指摘が同じ問題かは、原因、破った見える条件、直ったと言う基準の 3 つで決まる。3 つが同じなら、見つけた場所、通った道、再現の入力が違っても同じ問題で、どれかが違えば別の問題である。場所や言葉で分けると、同じ問題を別の物として何度も数え、直ったかを回をまたいで確かめられないためである。

- 1 つの問題を指す呼び名に、別の問題を持たせない。持たせると、直ったと言った時に、どちらが直ったかが分からなくなる。
- 直ったと言えるのは、直した物が在ることではなく、元の指摘の基準を満たしたときである。直しが別の構造や約束の問題を持ち込んでいれば、それは別の問題として数える。
- 直ったとした問題が戻ったと言える根拠は、再現の条件（コマンドか入力）、期待と実際の結果、失敗する場所の 3 つである。どれかが欠けると、戻ったのか、別の問題なのかを分けられない。

<!-- 出所: takt の Review Policy の Finding ID Tracking（<https://github.com/nrslib/takt/blob/main/builtins/en/facets/partials/policies/review-common.md>）、takt の findings-handling（<https://github.com/nrslib/takt/blob/main/builtins/en/workflows/rules/findings-handling.md>）。takt は、この条件で ID と状態（new、persists、resolved）を付けて追う。ID と状態は出力の形なので、この部品には入れていない。 -->
