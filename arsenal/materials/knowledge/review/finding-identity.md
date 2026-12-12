# 繰り返すレビューで、指摘を同じ物と数える条件

直してはレビューする繰り返しでは、指摘に ID を付け、回ごとに状態（新しい、残る、直った）を付けて追う。ID が無いと、同じ問題を別の言葉で何度も挙げ、直ったかどうかを回をまたいで確かめられない。

- 同じ ID にするのは、原因、破った見える条件、直ったと言う基準の 3 つが同じときである。見つけた場所、通った道、再現の入力が違うだけなら、同じ ID に確かめた所として足す。3 つのどれかが違えば、新しい ID にする。
- 1 つの ID には 1 つの問題だけを持たせる。前の ID を、別の問題を言うように書き換えない。
- 直ったとするのは、直した物が在ることではなく、元の指摘の基準を満たしたときである。直しが別の構造や約束の問題を持ち込んでいないかも、そのときに見る。
- 直ったとした指摘を開き直すには、再現の条件（コマンドか入力）、期待と実際の結果、失敗する場所の 3 つを示す。どれかが欠けた開き直しは、根拠にしない。

<!-- 出所: takt の Review Policy の Finding ID Tracking（<https://github.com/nrslib/takt/blob/main/builtins/en/facets/partials/policies/review-common.md>）、takt の findings-handling（<https://github.com/nrslib/takt/blob/main/builtins/en/workflows/rules/findings-handling.md>） -->
