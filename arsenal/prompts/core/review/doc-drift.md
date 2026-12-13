# 文書と実物の食い違い

文書が言う事のうち、実物（コード、設定、コマンド、ファイル）と合わない所を、文書と実物の食い違いと呼ぶ。名前が合うだけでは、合っているとしない。

- 文書に書いた物が在るか: コマンドとその引数、スクリプトの名前、パス、リンクの行き先、環境変数、設定のキー。無い物を書いた文書は、従った人をそこで止める。
- 振る舞いまで合うか: 使う人に見える約束を変えたときは、実装、テスト、文書が、同じ既定の値、要る設定、探す順、上書きの決まり、特別な書き方、エラーと失敗する条件を言っているかを見る。名前と引数が合っていても、どちらが勝つかや、いつ失敗するかが違えば、食い違いに数える。文書に従った人が、誤った結果かエラーに出会うためである。
- 時を付けて書く文書（CHANGELOG、リリースノートなど）と過去の記録は、書いた時点の事を言う文書で、今の動きの説明ではない。今の動きと違うだけでは食い違いに数えず、書いた時点でも誤りだった物と、新しく足した記録の事実の誤りを数える。

<!-- 出所: Elastic の Docs Patrol（<https://github.com/elastic/ai-github-actions/blob/main/.github/workflows/gh-aw-docs-patrol.md>）、github/awesome-copilot の docs-sync-audit（<https://github.com/github/awesome-copilot/blob/main/skills/docs-sync-audit/SKILL.md>）、Google の開発者向け文体ガイドの Timeless documentation（<https://developers.google.com/style/timeless-documentation>）、takt の Review Policy の Specification completeness と Handling Changelog and History Files（<https://github.com/nrslib/takt/blob/main/builtins/en/facets/partials/policies/review-common.md>）。名前を替えた物と消した物を言い残した所は、この部品に入れていない（直し残しの部品が受け持つ）。 -->
