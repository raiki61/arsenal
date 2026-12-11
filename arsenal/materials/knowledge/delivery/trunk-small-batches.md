# 変更を main に入れる間隔

変更を小さく分け、短い間隔で trunk（main）に入れる進め方を、trunk-based development と呼ぶ。DORA は、各開発者が少なくとも 1 日 1 回 trunk に入れる形をこう呼び、機能ブランチは数日から数週間の作業を抱えることが多いと対比する。DORA の 2016 年と 2017 年のデータでは、有効なブランチを 3 つ以下にし、1 日 1 回以上 trunk に入れ、コードフリーズと結合の期間を置かないチームほど、デリバリーの速さ、安定性、可用性が高かった。長く生きるブランチは大きなマージになり、大きなマージは不具合と後戻りを持ち込みやすいので、安定させる期間が要る。

<!-- 出所: DORA の Trunk-based development（<https://dora.dev/capabilities/trunk-based-development/>） -->
