---

name: deep-review
description: いまのブランチの変更（commit していない変更を含む）を、arsenal で深くレビューする。複数の観点で並べて見て、誤りと分かった指摘を外し、残りを原因ごとにまとめて返す。「arsenal で、この変更をレビューして」「deep-review を回して」と頼まれたときに使う。
---

# 変更を深くレビューする

arsenal のワークフロー `deep-review` を動かす。手順は、共通の手順 `run-workflow`（`${CLAUDE_PLUGIN_ROOT}/skills/run-workflow/SKILL.md`）を Read で読んで従う。そのファイルの中の、プラグインの根を指す変数（名前は CLAUDE_PLUGIN_ROOT）は、読んでも置き換わらず、打つコマンドの中でも空になる。この文書に出ている `${CLAUDE_PLUGIN_ROOT}`（arsenal を入れた場所のパスに置き換わった値）で読み替えて、コマンドに書く。
