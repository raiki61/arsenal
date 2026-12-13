# カナリアで変更を出すときの見方

カナリアは、変更を本番の一部（カナリア）にだけ入れ、残り（対照）と比べて、悪い変更を早く、小さい影響で見つける出し方である。エラーバジェットへの影響は、欠陥にさらした流量に比例する。たとえば、要求の 20% を失敗させる変更でも、流量の 5% のカナリアなら、全体の誤りの率は 1% で済む。カナリアの良し悪しを測る数は、SLI から考え始め、小さいカナリアでは、落ちる・要求が失敗するなど、問題をいちばんはっきり示す数を選ぶ。許す振る舞いの線が厳しすぎると良い変更を悪いと誤り、緩すぎると悪い変更を通す。同時に動かすカナリアは 1 つにする。少しの要求だけでカナリアを止めると、多様な要求を受ける系では役に立つ判断材料にならない。グラフを人が見て判断する方法は、問題の無いリリースが続くと小さな異常を雑音と片づけやすく、誤りの率、遅延、負荷を自動で測ってロールバックする方へ移すのがよい（ロールバックが安全である場合に限る）。

<!-- 出所: The Site Reliability Workbook: Canarying Releases（<https://sre.google/workbook/canarying-releases/>）、How release canaries can save your bacon - CRE life lessons（<https://cloud.google.com/blog/products/gcp/how-release-canaries-can-save-your-bacon-cre-life-lessons>） -->
