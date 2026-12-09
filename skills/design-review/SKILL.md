---

name: design-review
description: 画面（1 枚の HTML か URL）の見た目を、立場の違うデザイナーの役に講評させ、揃った指摘と直す物を返す。「arsenal で、この画面の見た目を講評して」「design-review を回して」と頼まれたときに使う。
---

# 画面の見た目を講評する

arsenal のワークフロー `design-review` を動かす。手順は、隣のスキル `run-workflow`（`${CLAUDE_PLUGIN_ROOT}/skills/run-workflow/SKILL.md`）に従う。そのスキルの 1（ワークフローを選ぶ）は飛ばし、`design-review` を選んだものとして 2 から進む。

起動に要る物（見る物、場面の一覧、制約、手本の画像）は、`${CLAUDE_PLUGIN_ROOT}/weapons/design-review.yaml` の `description` にある。場面の一覧は、使う人が言った画面の幅と高さで、`run-workflow` の 2 の一時のファイルの決まりに従って書く。言われていなければ、使う人に聞く。
