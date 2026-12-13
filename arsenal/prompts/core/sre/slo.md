# SLI と SLO と SLA の分け方と、目標の選び方

SLI は、提供しているサービスの水準の一面を測る数で、良い出来事の数を全部の出来事の数で割った比（成功した要求の割合など）にすると、0〜100% の尺度になって扱いやすい。SLO は、SLI に対する目標の値で、SLA は、SLO を満たした・外したときの結果（返金など）を約束する利用者との契約である。SLO と SLA は、目標を外したときに決まった結果があるかで見分け、結果が無ければ SLO である。目標は、測れる物からでなく、利用者が気にする事から選び、今の性能をそのまま目標にしない。100% は目標にしない。達成できず、利用者も気づかず、変更をほとんど入れられなくなるためである。遅延のような数は、平均では尾の遅さが隠れるので、分布（50 や 99 のパーセンタイル）で見る。SLO の数は、系の性質を覆えるだけの少ない数に絞り、利用者に示す SLO より内向きの SLO を厳しくして余裕を残す。実際の性能が SLO を大きく上回り続けると、利用者がその性能を当てにし始めるので、上回りすぎない。

<!-- 出所: Site Reliability Engineering: Service Level Objectives（<https://sre.google/sre-book/service-level-objectives/>）、The Site Reliability Workbook: Implementing SLOs（<https://sre.google/workbook/implementing-slos/>） -->
