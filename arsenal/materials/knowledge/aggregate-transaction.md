# 集約とトランザクションの境界

ドメイン駆動設計の集約は、1 つのトランザクションの中で不変条件をそろえる範囲である。Vernon は、よく設計された境界づけられたコンテキストは、1 つのトランザクションで 1 つの集約のインスタンスだけを変更するとする。小さな集約は性能と拡張に優れ、コミットを妨げる衝突も起きにくい。ほかの集約は、オブジェクトの参照ではなく、全体で一意な ID で参照する。1 つの集約への操作が、ほかの集約の業務の規則も動かす必要があるなら、結果整合にする。どれだけの遅れを許せるかは、業務の担当者に確かめる。

<!-- 出所: Effective Aggregate Design Part I（<https://www.dddcommunity.org/wp-content/uploads/files/pdf_articles/Vernon_2011_1.pdf>）、Effective Aggregate Design Part II（<https://www.dddcommunity.org/wp-content/uploads/files/pdf_articles/Vernon_2011_2.pdf>） -->
