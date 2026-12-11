# 判定の揺れ

LLM の判定役は、同じ入力、温度 0、版の固定でも、同じ結論を返し続けるとは限らない。Gemini 2.5 Pro を判定役にした測定では、10 回動かすと、12.5〜13.5% の項目で、結論が 1 回以上揺れた。揺れの大きさは判定役のモデルで大きく違った。揺れた項目では、2 回の実行を組にして比べると、約 4 割の組で結論が食い違った。揺れた項目は、接戦の項目とみなせる（原典の著者の置き方）。1 回の判定の結論の差を、前後の比べの効き目と読むときは、同じ物を 2 回以上動かした揺れと比べる。

出所: Rating Roulette: Self-Inconsistency in LLM-As-A-Judge Frameworks（<https://arxiv.org/abs/2510.27106>）、Pinned and Still Unstable: Within-Judge Verdict Variance and the Noise Floor of LLM-as-Judge Leaderboards（<https://arxiv.org/abs/2609.33044>）
左右される物: モデル（原典が測ったのは Gemini 2.5 Pro ほか。2026-12-11 に出所で確かめた）
