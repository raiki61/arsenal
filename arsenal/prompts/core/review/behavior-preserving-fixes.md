# 振る舞いを変えない直し

直しは、元の振る舞いを変えない。テストの期待を緩めて通す直しと、指摘が出なくなるだけの言い換えは、直しに数えない。LLM の書き換えは、19〜35% が元と同じ動きにならず、そのうち約 2 割は今あるテストで見つからなかったため。テストが通ったことだけを、動きが同じ裏付けにしない。

<!-- 出所: A Differential Fuzzing-Based Evaluation of Functional Equivalence in LLM-Generated Code Refactorings（<https://arxiv.org/abs/2602.15761>）、Optimizing the Score, Losing Sight of the Task: Reward Hacking Across Weights, Selection, and Prompts（<https://arxiv.org/abs/2609.25848>） -->
