# 簡素化の指摘を直す手順

1. 道具に変更を見させ、道具が採った指摘を直させる。どれを直すかは道具に任せ、道具が直さなかった指摘を、自分で直さない。
   - 直しは、元の振る舞いを変えない。テストの期待を緩めて通す直しと、指摘が出なくなるだけの言い換えは、直しに数えない。LLM の書き換えは、19〜35% が元と同じ動きにならず、そのうち約 2 割は今あるテストで見つからなかったため。テストが通ったことだけを、動きが同じ裏付けにしない。
2. 道具が挙げた指摘の全部について、直した物も直さなかった物も、1 件ずつ、重さと、当たった場所と、直したかどうかを決める。
3. 直した所を、ファイルごとに、何をどう変えたかで短くまとめる。

出所: A Differential Fuzzing-Based Evaluation of Functional Equivalence in LLM-Generated Code Refactorings（<https://arxiv.org/abs/2602.15761>）、Optimizing the Score, Losing Sight of the Task: Reward Hacking Across Weights, Selection, and Prompts（<https://arxiv.org/abs/2609.25848>）
左右される物: モデル（原典が測ったのは GPT-4o、Qwen-2.5 など 6 つ。2026-12-11 に出所で確かめた）
