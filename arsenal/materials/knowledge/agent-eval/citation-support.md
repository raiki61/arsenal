# AI が付けた根拠の確かさ

LLM に、答えの文ごとに根拠（引いた文書）を付けさせても、付けた根拠がその文を支えるとは限らない。ALCE の評価（2023 年のモデルの測定）では、ELI5 のデータで、測った中で最も良いモデルでも、答えの約半分（50%）で、根拠が文を支えきっていなかった。原典は、引いた文書が文を支えるかを、文ごとに自動で採点する。

<!-- 出所: Enabling Large Language Models to Generate Text with Citations（Gao, Yen, Yu, Chen。EMNLP 2023。<https://arxiv.org/abs/2305.14627>） -->
