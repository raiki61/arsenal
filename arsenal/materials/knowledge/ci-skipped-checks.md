# 飛ばされた CI のジョブ

GitHub Actions で、条件で飛ばされたジョブは、状態を成功と報告する。必須の検査に指定していても、PR のマージを止めない。必須の検査が、飛ばされたときにも通るなら、その検査は成り立たなくても合格になる。`pull_request_target` で起動するワークフローが、PR の側の信頼できないコードを checkout して動かすのは、危ない書き方である。

出所: GitHub の Status checks（<https://docs.github.com/en/pull-requests/reference/status-checks>）、Keeping your GitHub Actions and workflows secure Part 1: Preventing pwn requests（<https://securitylab.github.com/resources/github-actions-preventing-pwn-requests/>）
左右される物: GitHub（2026-12-11 に出所で確かめた）
