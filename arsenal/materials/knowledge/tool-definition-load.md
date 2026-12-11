# 道具の定義が文脈を食う量

道具の定義（名前、説明、引数の形）は、会話が始まる前から文脈を使う。Anthropic の例では、5 つの MCP サーバーの 58 個の道具が、約 5 万 5 千トークンを使った。同社の中では、減らす前に 13 万 4 千トークンを使った例がある。道具の選び違いと引数の誤りが、もっとも多い失敗である。道具を必要なときに探して読み込ませる方式（Tool Search Tool）は、トークンを 85% 減らし、MCP の評価の正答率を、Opus 4 で 49% から 74% に、Opus 4.5 で 79.5% から 88.1% に上げた。この方式が見合うのは、道具の定義が 1 万トークンを超えるか、道具が 10 個以上あるときである。引数の込み入った道具は、定義に使い方の例を添えると、正答率が 72% から 90% に上がった。

出所: Introducing advanced tool use on the Claude Developer Platform（<https://www.anthropic.com/engineering/advanced-tool-use>）
左右される物: Claude API、モデル（原典が測ったのは Claude Opus 4 と Opus 4.5。2026-12-11 に出所で確かめた）
