# 指示ファイルに書く物と長さ

リポジトリの指示ファイル（AGENTS.md、CLAUDE.md など）は、毎回の会話の頭に読み込まれ、関係の無い作業でも文脈を使う。指示ファイルを与えた評価では、課題の成功率は概して上がらず、推論の費用は平均で 20% を超えて増えた。指示そのものはよく守られたが、リポジトリの概要の説明は役に立たず、役に立ったのは、そのリポジトリに固有の、標準でないやり方の指定だった。書く物は、コードを読んでも分からない事に絞る。確かめのコマンド、読み違えやすい所（真似してはいけない古い書き方など）、リポジトリに無い決定、2 回直させた事が当たる。Anthropic の文書は、1 ファイルを 200 行未満に保つよう勧め、長いファイルは文脈を使い、守られる割合を下げるとする。守られない行に強調の語を足しても、直らないことが多い。ファイルが長くなって埋もれたか、例外を許さない決まりで、仕組みで止めるべき物かのどちらかである。

出所: Evaluating AGENTS.md: Are Repository-Level Context Files Helpful for Coding Agents?（<https://arxiv.org/abs/2602.11988>）、Best practices for Claude Code（<https://code.claude.com/docs/en/best-practices>）、How Claude remembers your project（<https://code.claude.com/docs/en/memory>）
左右される物: Claude Code、モデル（2026-12-11 に出所で確かめた）
