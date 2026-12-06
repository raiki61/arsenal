---
description: 入力のファイルを読んで差分をレビューする（値を差し込まない固定の文）
---
$ARTIFACTS_DIR/review/input.json を読め。
change が差分、previous_findings が前回の指摘である。
ファイルを読めたら read_ok を true、previous_findings の件数を finding_count、1 件目の key を first_key に入れ、change が何を変えたかを verdict_on_change に 1 文で書け。
ファイルが無ければ read_ok を false にして、ほかは空にせよ。
