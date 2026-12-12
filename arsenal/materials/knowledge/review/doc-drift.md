# 文書と実物の食い違い

文書が言う事のうち、実物（コード、設定、コマンド、ファイル）と合わない所を、文書と実物の食い違いと呼ぶ。名前が合うだけでは、合っているとしない。

- 文書に書いた物が在るか: コマンドとその引数、スクリプトの名前、パス、リンクの行き先、環境変数、設定のキー。消した物や名前を替えた物を、まだ書いていないか。
- 振る舞いの決まりまで合うか: 使う人に見える約束を変えたときは、実装、テスト、文書の 3 つが、同じ探す順、上書きの決まり、特別な書き方、失敗する条件を言っているかを見る。名前と引数が合っていても、どちらが勝つかや、いつ失敗するかが違えば、食い違いに数える。
- 食い違いに数えない物: 変更の履歴（CHANGELOG、リリースノートなど）と過去の記録は、その時に何が変わったかの記録で、今の動きの説明ではない。今の名前や動きと違うだけでは誤りに数えず、書いた時点でも誤りだったと示せたときだけ直させる。新しく足した記録の事実の誤りと、壊れたリンクや字の誤りは数える。

<!-- 出所: takt の Review Policy の Specification completeness と Handling Changelog and History Files（<https://github.com/nrslib/takt/blob/main/builtins/en/facets/partials/policies/review-common.md>）、Elastic の Docs Patrol（<https://github.com/elastic/ai-github-actions/blob/main/.github/workflows/gh-aw-docs-patrol.md>） -->
