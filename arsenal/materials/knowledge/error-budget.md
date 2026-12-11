# エラーバジェットで、変更の速さと信頼性を決める

エラーバジェットは、100% から SLO を引いた、期間の中で許される失敗の量である。たとえば、ある期間の要求の 0.0002% を失敗させた問題は、SLO が 99.999% なら、その期間のエラーバジェットの 20% を使ったことになる。SLO を満たしてエラーバジェットが残っている間は、新しいリリースを出してよく、使い切ったら、リリースを止めて信頼性の作業に回す。こうすると、変更を急ぎたい側と安定させたい側が、同じ数を見て、リリースの速さとテストの厚さを決められる。止める・遅くする条件は、事前にエラーバジェットのポリシーとして文書で決め、関わる側が合意しておく。原典の例のポリシーは、直近 4 週でエラーバジェットを超えたら、最優先の不具合と安全上の直し以外の変更とリリースを、SLO の中に戻るまで止め、1 件の障害が 4 週のエラーバジェットの 20% を超えて使ったら、ポストモーテムを書く。数の計算や取るべき行動で揉めたときに、誰が決めるかも、ポリシーに書いておく。

<!-- 出所: Site Reliability Engineering: Embracing Risk（<https://sre.google/sre-book/embracing-risk/>）、The Site Reliability Workbook: Implementing SLOs（<https://sre.google/workbook/implementing-slos/>）、The Site Reliability Workbook: Example Error Budget Policy（<https://sre.google/workbook/error-budget-policy/>） -->
