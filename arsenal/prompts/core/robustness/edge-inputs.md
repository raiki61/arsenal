# ふつうと違う入力で崩れないか

境界値分析（boundary value analysis）は、扱いの変わる境目の値で試す、テストの技法である。ここでは、コードを読むときに、同じ考えで入力を頭の中で入れてみる。

- 数: 0 個、1 個、2 個、上限ちょうど、上限を 1 つ超える、とても多い。
- 形: 空、重なり、逆の順、深い入れ子、等しいが同じではない値（`0` と `0.00`）。
- 状態: 使い切った後、閉じた後、始まる前、2 回目。
- 種類: 同じ経路を通るほかの種類。手元で試した 1 種類だけで成り立っていないか。

崩れると言うときは、どの入力で、どの行が、どんな結果になるかを 1 つ書く。その値が届かないと、呼ぶ側を見て言えるなら、挙げない。

例:

- だめ: 範囲の最大値を、いつも終わりの値で返す。使い切った後でも、値があると答える。良い: 後ろから 1 つ取る処理に任せ、使い切った後は「無い」を返す。
- だめ: 入れ子を、再帰呼び出しで読み取る。使う人が `[[[[…` を渡すと、スタックがあふれる。良い: 自前のスタックで持つ。

<!-- 出所: ISTQB の用語集の boundary value analysis（<https://istqb-glossary.page/boundary-value-analysis/>）、rust-lang/rust の PR 47180（<https://github.com/rust-lang/rust/pull/47180#discussion_r159903903>）、rust-lang/regex の PR 346（<https://github.com/rust-lang/regex/pull/346#discussion_r102608958>）、PostgreSQL のレビュー（<https://www.postgresql.org/message-id/CA%2BTgmob8og%2B9HzMg1vM%2B3LwDm2f_bHUi9%2Bg1bqLDTjqpw5s%2BnQ%40mail.gmail.com>。等しいが同じではない値）。例は、上から PR 47180 と PR 346 の指摘と直しを短く作り直した。 -->
