# walk-review を試す題材

ワークフロー `walk-review` の文を直したときに、出来を見比べるための題材である。人が付けた指摘が分かっている公開の PR を、指摘が付いた時点のコミットで使う。

- 題材ごとに書くのは、PR と使った時点のコミット、人がした指摘、何が出たら「拾えた」とするか、文を直すのに使ったか、の 4 つだけにする。コードの写し、実行の出力、成績は書かない。
- 直すのに使った題材での良し悪しは、答えに合わせて文を直しただけかもしれないので、効き目の証拠にしない。
- 載せるのは、公開のリポジトリの題材だけにする。人の名前は書かない。
- 試すときは、このファイルを、レビューする AI に渡さない。答えが書いてあるためである。

## canonical/microovn の PR 259

- PR とコミット: <https://github.com/canonical/microovn/pull/259> の `6d9eba068fab22c4cb0dc06198576ff4e985de40`
- 人がした指摘: <https://github.com/canonical/microovn/pull/259#discussion_r2313177670>
- 拾えたとする条件: `microovn/frr/bgp/redirect.go` が netplan の構造体や map を直に組み立てている事を問題とし、組み立てを netplan の側へ移す直しを書いた。
- 文を直すのに使ったか: 使った。

## canonical/python-libmaas の PR 40

- PR とコミット: <https://github.com/canonical/python-libmaas/pull/40> の `41377b9aa0c19f1c6672018a0fef27fb093ddf7e`
- 人がした指摘: <https://github.com/canonical/python-libmaas/pull/40#discussion_r85204017>
- 拾えたとする条件: `rfile._data` への手入れを問題とし、物の側に項目を持たせる直しを書いた。
- 文を直すのに使ったか: 使った。
