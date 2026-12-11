# 会話をまたぐ長い作業の引き継ぎ

1 つの会話に収まらない長い作業を AI に続けさせると、一度に全部を作ろうとする、全体が終わる前に終わったと言う、壊れた状態や記録の無い進み具合を残す、確かめずに機能を済みにする、の 4 つの失敗が出た。Anthropic の対策は、最初の会話だけで足場を作ることである。起動のスクリプト、作業の記録のファイル、全部の機能を未達として並べた一覧、最初の commit を作る。後の会話は、1 回に 1 つの機能だけを進め、説明の付いた commit と記録の更新で終える。始めに、作業フォルダ、git の履歴、記録、一覧を読み、動く状態かを確かめてから新しい作業に入る。一覧を Markdown でなく JSON にしたのは、モデルが JSON のファイルを不適切に書き換えにくかったためである。

出所: Effective harnesses for long-running agents（<https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents>）
確かめた日: 2026-12-11
