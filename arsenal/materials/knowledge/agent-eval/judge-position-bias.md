# 判定役の位置と長さの偏り

LLM を判定役に使うと、判定は、答えが置かれた位置と、答えの長さに引かれる。それぞれ、位置の偏り、長さの偏りと呼ぶ。自分と同じモデルが書いた物を好む偏り（自分を好む偏り）もある。MT-Bench の原典は、2023 年のモデルの測定で有無を決められなかったが、後の測定では、GPT-4 と Llama 2 は自分の書いた物を偶然より高い率で見分け、見分ける力を微調整で強めると、自分を好む偏りもそれにつれて強まった（線形の相関）。判定役を、判定される物を書いたモデルと別のモデルにすれば、この偏りは働かない。判定の当否と重さは、並んだ順、長さ、書いた者で変えない。

<!-- 出所: Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena（<https://arxiv.org/abs/2306.05685>）、LLM Evaluators Recognize and Favor Their Own Generations（<https://arxiv.org/abs/2404.13076>） -->
