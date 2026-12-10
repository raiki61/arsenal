---

name: design-review
description: 画面（1 枚の HTML か URL）の見た目を、立場の違う役に講評させ、揃った指摘と直す物を返す。「arsenal で、この画面の見た目を講評して」「design-review を回して」と頼まれたときに使う。
---

# 画面の見た目を講評する

arsenal のワークフロー `design-review` を動かす。手順は、隣のスキル `run-workflow`（`${CLAUDE_PLUGIN_ROOT}/skills/run-workflow/SKILL.md`）に従う。ワークフローを選ぶ所では、`${CLAUDE_PLUGIN_ROOT}/weapons/design-review.yaml` を選び、その `description` を読んで従う。
