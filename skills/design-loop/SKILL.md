---

name: design-loop
description: 画面（1 枚の HTML のファイル）を、立場の違うデザイナーの役に講評させ、選んだ指摘をファイルに当てて、撮り直して講評し直すのを、重い指摘が無くなるまで繰り返す。「arsenal で、この画面を直して」「design-loop を回して」と頼まれたときに使う。講評だけなら design-review を使う。
---

# 画面を講評して直す繰り返し

arsenal のワークフロー `design-loop` を動かす。手順は、隣のスキル `run-workflow`（`${CLAUDE_PLUGIN_ROOT}/skills/run-workflow/SKILL.md`）に従う。そのスキルの 1（ワークフローを選ぶ）は飛ばし、`design-loop` を選んだものとして 2 から進む。

このワークフローは、渡した HTML のファイルを書き換える。起動の前に、そのファイルが git で戻せる状態かを使う人に確かめる。
