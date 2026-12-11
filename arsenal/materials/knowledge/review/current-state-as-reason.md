# 標準から外れてよい理由

変更が一般の構造や定石から外れているとき、外れてよい理由に数えるのは、外の基準（書かれた意図、一般の構造、業界の定石）と、変更の外の動かせない事実（外の道具の仕様、法や契約など、原典で示せる物）である。リポジトリの今の状態（今の設定、コード、置き方、慣習、今ある検査）は、言い方を変えても理由にしない。周りがすでに外れていると、外れた形が「周りと揃っている」ように見えるためである。

- 外れた形に何度も出会い、そのたびに大事に至らないと、外れた形が当たり前として受け入れられていく。Vaughan は、Challenger の事故に至る NASA の判断を調べ、この過程を逸脱の常態化（normalization of deviance）と名付けた。
- AI のコーディングエージェントは、リポジトリにある前例に強く従う。前例がエージェントの既定の選びとぶつかった 360 回の試行のうち、359 回で前例に従った。どちらを優先するかを書いた決まりの文は、コードの例だけよりよく効いた（2 つのエージェントと 2 つの実装の組で、60 回中 59 回と 38 回）。
- 結論は、自分が書いた根拠から出す。根拠が「最適化にすぎない」「今そうなっている」だけなら、「残してよい」と結ばない。

<!-- 出所: The Challenger Launch Decision: Risky Technology, Culture, and Deviance at NASA（Diane Vaughan。University of Chicago Press, 1996。<https://press.uchicago.edu/ucp/books/book/chicago/C/bo22781921.html>）、Precedent or Intent? What Coding Agents Follow When Evolving Existing Code（<https://arxiv.org/abs/2610.38244>） -->
