---

name: deep-review
description: いまのブランチの変更（commit していない変更を含む）を、arsenal で深くレビューする。複数の観点で並べて見て、誤りと分かった指摘を外し、残りを原因ごとにまとめて返す。「arsenal で、この変更をレビューして」「deep-review を回して」と頼まれたときに使う。
---

# 変更を深くレビューする

arsenal のワークフロー `deep-review` を動かす。手順は、共通の手順 `run-workflow`（`${CLAUDE_PLUGIN_ROOT}/skills/run-workflow/SKILL.md`）を Read で読んで従う。そのファイルの中の、プラグインの根を指す変数は、`${CLAUDE_PLUGIN_ROOT}` に置き換えて打つ。
