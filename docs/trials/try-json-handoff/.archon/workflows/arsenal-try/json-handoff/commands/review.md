---
description: 入力のファイルを読んで差分をレビューする（値を差し込まない固定の文）
# $ARTIFACTS_DIR は、実行ごとに Archon が作る置き場（artifacts のディレクトリ）のパス。
# Archon がこの文を AI に渡す前に、実際のパスに置き換える。
# input.json は、前のノード prepare-review（scripts/write-input.ts）がその置き場の review/ の下に書く。
---
$ARTIFACTS_DIR/review/input.json を読め。
このファイルは JSON で、フィールド change が差分、フィールド previous_findings が前回の指摘の配列である。指摘の 1 件は key（指摘を見分ける名前）と severity を持つ。
答えは JSON で返し、次の 4 つのフィールドに値を入れよ。
ファイルを読めたら read_ok を true、previous_findings の件数を finding_count、previous_findings の 1 件目の key の値を first_key に入れ、change が何を変えたかを verdict_on_change に 1 文で書け。
ファイルが無ければ read_ok を false にして、ほかは空にせよ。
