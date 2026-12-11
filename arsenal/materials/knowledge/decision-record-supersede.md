# 受理した決定の記録を変えるとき

ADR（アーキテクチャの決定の記録）は、決定とその文脈と結果を書く文書で、ADR の集まりが決定ログになる。チームが受理した ADR は、書き換えない。新しい知見で別の決定が要るときは、新しい ADR を出し、受理されたら、それが前の ADR を置き換え（supersede）、古い ADR の状態を置き換え済みにする。却下した ADR にも、同じ話題の議論を繰り返さないよう、却下の理由を書く。こうすると、決定ログは、過去の決定とその理由の履歴として残る。

<!-- 出所: Architectural decision record process（<https://docs.aws.amazon.com/prescriptive-guidance/latest/architectural-decision-records/adr-process.html>） -->
