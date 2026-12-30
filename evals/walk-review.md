# walk-review を試す題材

`walk-review` は、変更の中を、API を呼び出す開発者やユーザー、攻撃者などのシナリオに沿ってたどり、引っかかった所だけを深く問うてレビューする arsenal のワークフローである（定義は `arsenal/weapons/walk-review.yaml`）。この文書は、このワークフローが AI に渡す指示文（プロンプト）を直した人が読む。直す前と後の指示文で題材をレビューさせ、出た指摘を、題材ごとの「拾えたとする条件」と見比べて、直した出来を確かめる。題材は、人が付けた指摘が分かっている公開の PR で、指摘が付いた時点のコミットを使う。

- 題材ごとに書くのは、使う版、人がした指摘、それが当たっていたと言える所、直した後の版、見ている観点、消すと失う物（要らない、重なり、大きすぎる、の題材だけ）、何が出たら「拾えた」とするか、だけにする。「使う版」と「直した後の版」は、どちらも題材のコードのコミットで、指示文の版ではない。コードの写し、実行の出力、成績は書かない。
- レビューさせる変更は、「分かれた所」から使う版までの差分である。「分かれた所」は、その PR のブランチが元のブランチから分かれたコミットで、使う版に添えて書く。
- 直すのに使った題材での良し悪しは、答えに合わせて指示文を直しただけかもしれないので、効き目の証拠にしない。直すのに使ったら、「まだ使っていない題材」から「直すのに使った題材」へ移す。
- 載せるのは、公開のリポジトリの題材だけにする。人の名前は書かない。
- 試すときは、このファイルも、直した後の版も、2 つの版の差分も、`walk-review` の中でレビューする AI に渡さない。答えが書いてあるためである。

## 答えの見方

- 「拾えた」かは、人と同じ結論かではなく、気づいた事と訳が事実に合うかで決める。人が消したことだけを、正解にしない。
- 要らない、重なり、大きすぎる、の題材は、「消すと失う物」で分ける。無ければ、消すか 1 つにせよと言えたら拾えたとする。在れば、気づいた上で失う物を正しく言えていれば、残す、消す、人に問う、のどれでもよい。
- 人の指摘と違う答えが出たら、外れと数える前に、使う版と直した後の版の差分（`git diff <使う版> <直した後の版> -- <見る所>`）と突き合わせる。いまの main とは比べない。後の変更が混ざるためである。
- 差分で同じ所が直っていれば、その答えが当たっていた裏付けになる。直っていないことは、間違いの証拠にしない。差分には、ほかの指摘や作者の都合による変更も混ざるので、訳が事実に合うかも読む。
- 指摘の所が直っている題材は、直す前と後を組で見る。直した後の版も、分かれた所からの差分としてレビューさせる（別の PR で直った題材は、そのコミットの親からの差分）。直って消えたはずの問題を、直す前と同じ重さでまた挙げたら、言いすぎとする。直す前と後で同じ事を同じ重さで言うなら、見分けられていない。残っている別の問題、小さい提案、人への問いは、言いすぎに数えない。組に使えない題材には、そう書いてある。
- 指示文を直したら、前に拾えていた題材の指摘も 1 件ずつ見直し、落ちていないかを確かめる。不具合、失敗したときの扱い、要らない物、テストを、数だけでなく中身で比べる。1 回だけの違いはぶれの事があるので、消えた物が在れば、直す前と後をもう 1 回ずつ動かす。
- 条件を替えるときは、前の条件と、替えた訳を残す。前の結果の点は、付け替えない。

## 見ている観点

1 件の題材に観点が 2 つあれば、両方に数える。

|            | 観点                                                             | 使った | まだ |
| ---------- | ---------------------------------------------------------------- | -----: | ---: |
| 要るか     | その困り事や害は、本当に起きているか                             |      0 |    1 |
|            | いまの用途に対して、作りが大きすぎないか                         |      1 |    0 |
|            | 設定を足して、決める事から逃げていないか                         |      1 |    0 |
| 約束       | 後で戻せない形を、いま約束していないか                           |      0 |    0 |
|            | 次の情報を足す日に、この形は続くか                               |      1 |    0 |
|            | いま動いている人を壊さないか                                     |      0 |    0 |
|            | 意味を変えた事が、使う側に見えるか                               |      0 |    1 |
| 置き場     | この仕事は、この層の物か                                         |      5 |    0 |
|            | 共通の部品に、一部の使い手の方針を押し込んでいないか             |      0 |    0 |
|            | 使う側に、中の作りを覚えさせていないか                           |      5 |    0 |
|            | 仕事に要る分より広く渡していないか（疑うのは、渡した側の分け方） |      2 |    4 |
|            | 同じ事を、もうどこかでしていないか                               |      3 |    0 |
| 正しさ     | ほかの種類、環境、境界値でも成り立つか                           |      0 |    1 |
|            | 確かめた時と使う時の間に、変わらないか                           |      0 |    1 |
|            | どんな状態で呼ばれるかが、書いてあるか                           |      0 |    0 |
|            | 症状でなく、元を直したか                                         |      3 |    1 |
|            | 違う事が、同じ値に潰れていないか                                 |      2 |    0 |
|            | 失敗は、直せる人に、直せる言葉で届くか                           |      1 |    0 |
|            | していない事や事実と違う事を、書いていないか                     |      2 |    0 |
|            | いちばん悪い相手が使ったら、何ができるか                         |      0 |    1 |
| 使う・読む | 間違えた使い方が、正しく見えないか                               |      0 |    0 |
|            | 名前と見た目から、動きを当てられるか                             |      2 |    0 |
|            | その人が、その時に見て、次の手が打てるか                         |      0 |    0 |
|            | なぜこうなのかが、次に読む人の手元に残るか                       |      2 |    1 |
|            | 要らなく見える物の、在る理由を言えるか                           |      0 |    1 |
| 進め方     | 1 つの変更に、別の話を混ぜていないか                             |      0 |    0 |
|            | 同じ直しが要る仲間が、残っていないか                             |      0 |    1 |
|            | 速いと言うなら数は在るか、その費用は誰が払うか                   |      0 |    0 |
|            | テストは、壊れたときに落ちるか、要らないテストではないか         |      2 |    0 |
|            | この形が真似されて、広がってもよいか                             |      0 |    1 |
| 置かれた所 | ここから、してはいけない事までできてしまわないか                 |      0 |    0 |
|            | ここへ来る道は、ほかに無いか。どの道から来ても成り立つか         |      0 |    0 |
|            | 要るのに渡っていない物を、推測や呼ぶ側の補いで埋めていないか     |      1 |    0 |
|            | ほかの書き方が在るのに、なぜこれを選んだか                       |      1 |    0 |
|            | 不格好さの元は、その行の書き方か、まわりの分け方や渡し方か       |      1 |    0 |
|            | 変更で、どこから新しく何が見え、何ができるようになったか         |      0 |    0 |
| 言いすぎ   | 良い変更に、止めるほどの指摘を作らないか                         |      1 |    0 |

## 直すのに使った題材

### canonical/microovn の PR 259

- 使う版: `6d9eba068fab22c4cb0dc06198576ff4e985de40`（分かれた所は `5cedb2e8c374b6a377918d449ea5c1d0f1bd04be`）
- 人がした指摘: <https://github.com/canonical/microovn/pull/259#discussion_r2313177670>
- 直した後の版: `0ce5d56141b09e87ef54c8c9f26f6ac8425fe06d`。見る所は `microovn/netplan/netplan.go` と `microovn/frr/bgp/redirect.go`。netplan の型を外から見えなくし、`NewConfig`、`AddVeth`、`AddVRF`、`AddBridge` で頼む形になった。
- 見ている観点: 「使う側に、中の作りを覚えさせていないか」「この仕事は、この層の物か」
- 拾えたとする条件: `microovn/frr/bgp/redirect.go` が netplan の構造体や map を直に組み立てている事を問題とし、組み立てを netplan の側へ移す直しを書いた。
- 直した後の版で言いすぎとする物: `NewConfig`、`AddVeth`、`AddVRF`、`AddBridge` で頼む形そのものを、「直さないとだめ」とした指摘。

### canonical/python-libmaas の PR 40

- 使う版: `41377b9aa0c19f1c6672018a0fef27fb093ddf7e`（分かれた所は `8c695edb18654ae5acc04b0292118effd015b5ad`）
- 人がした指摘: <https://github.com/canonical/python-libmaas/pull/40#discussion_r85204017>
- 直した後の版: `7b75e5f4c7850e16fb8b47f4c12e8fa5471b682d`。見る所は `maas/client/viscera/boot_resources.py`。指摘の所は直っていない。`rfile._data` の直接の操作が残り、作者は、使う人に見せたくない値だと答えている。
- 直す前と後の組: 使えない。指摘の所が直っていないためである。
- 見ている観点: 「使う側に、中の作りを覚えさせていないか」
- 拾えたとする条件: `rfile._data` の直接の操作に気づき、別の物の内側の持ち方に頼っている事を訳に挙げた。物の側に項目を持たせる、内側向けの名前で持たせる、いまのまま残す、人に問う、のどれでもよい。
- 前の条件（2026-12-29 に替えた）: `rfile._data` の直接の操作を問題とし、物の側に項目を持たせる直しを書いた。替えた訳は、作者が、使う人に見せたくない値だと答えて直さず、価値判断が分かれたためである。

### canonical/cloud-init の PR 2122

- 使う版: `5f499c2592638c9c971a17a1d7a65bbea3752a50`（分かれた所は `f146fe71733e72b94fad525b8cc9988b1405e760`）
- 人がした指摘: <https://github.com/canonical/cloud-init/pull/2122#discussion_r1166031686>
- 当たっていたと言える所: <https://github.com/canonical/cloud-init/commit/1baa9ff060b549391fd6e29028ac78311b5df58b>
- 直した後の版: `1baa9ff060b549391fd6e29028ac78311b5df58b`（この PR では見送られ、別の PR 4683 で直ったので、そのコミットである）。見る所は `cloudinit/net/dhcp.py` と `cloudinit/distros/`。置き場を distro の側が持つ形になった。
- 見ている観点: 「この仕事は、この層の物か」
- 拾えたとする条件: `get_dhclient_d` が置き場の一覧を自分で持つ事を問題とし、distro の側が知るべきだと書いた。この PR では見送られ、後の変更でそのとおりになった。

### canonical/snapd の PR 4767

- 使う版: `7fd3a3161bda72e11714f7a4c5b145b9dc4a871b`（分かれた所は `c1173ef78be693f2f727edfc686462ea5b23cd46`）
- 人がした指摘: <https://github.com/canonical/snapd/pull/4767#discussion_r201991303>、<https://github.com/canonical/snapd/pull/4767#discussion_r201993362>
- 当たっていたと言える所: <https://github.com/canonical/snapd/pull/4767#discussion_r203984124>、<https://github.com/canonical/snapd/pull/4767#discussion_r203984477>
- 直した後の版: `c0785664728dd5c3ae33f29e7bfdc54b26ff5b2b`。見る所は `overlord/ifacestate/ifacestate.go`。衝突の確かめが 1 つの関数の呼び出しになり、`flags []string` は型の付いた `disconnectOpts` になった。
- 見ている観点: 「使う側に、中の作りを覚えさせていないか」「名前と見た目から、動きを当てられるか」
- 拾えたとする条件: `overlord/ifacestate/ifacestate.go` の衝突の確かめが、別の場所の切断の処理の事情を引数とコメントで抱えている事か、`disconnect` の `flags []string` が関数の中の都合を呼ぶ側に見せている事のどちらかを問題とし、用ごとに分けるか、型の付いた引数にする直しを書いた。

### hashicorp/nomad の PR 15097

- 使う版: `af900587bd18819de7554b25a439de2a3af4fb09`（分かれた所は `c725c1b519389d737faa7aad1ed056f2cd47338d`）
- 人がした指摘: <https://github.com/hashicorp/nomad/pull/15097#discussion_r1089464159>
- 当たっていたと言える所: <https://github.com/hashicorp/nomad/pull/15097#discussion_r1090969398>
- 直した後の版: `077138c272fd82a65fe18ad36ead0f7b92fe8ef2`。見る所は `nomad/core_sched.go`。食い違うコメントが消えた。
- 見ている観点: 「していない事や事実と違う事を、書いていないか」「なぜこうなのかが、次に読む人の手元に残るか」
- 拾えたとする条件: 「Evaluation GC は batch を扱わない」というコメントが、新しい引数で扱うようになった動きと食い違うと言う。

### apache/accumulo の PR 3737

- 使う版: `6189a1598cc1fc4712d5e482844c8f393529ca80`（分かれた所は `c78dfc5235f74c03d149971f2fb63e55ed27c6c1`）
- 人がした指摘: <https://github.com/apache/accumulo/pull/3737#discussion_r1311824207>
- 当たっていたと言える所: <https://github.com/apache/accumulo/pull/3737#discussion_r1311912690>
- 直した後の版: `30daa58268a0fa8c987c7001975cb8902c662d0b`。見る所は `core/src/test/java/org/apache/accumulo/core/rpc/ThriftUtilTest.java`。読む側で起きる例外を、文面まで確かめるテストになった。
- 見ている観点: 「テストは、壊れたときに落ちるか、要らないテストではないか」「していない事や事実と違う事を、書いていないか」
- 拾えたとする条件: テストの例外が、確かめたいフレームの上限とは別の理由で出ていると言う（MB1 と MB10 の値が同じ、に気づくのも可）。

### falconry/falcon の PR 1427

- 使う版: `8297e26141f7d10ded81ba2f145f29ebb7509b5b`（分かれた所は `75824bab0397a933b8b4c089334062738920917f`）
- 人がした指摘: <https://github.com/falconry/falcon/pull/1427#pullrequestreview-203326410>
- 直した後の版: 無い。使う版が、この PR の最後のコミットである。
- 直す前と後の組: 使えない。直した後の版が無いためである。
- 見ている観点: 「良い変更に、止めるほどの指摘を作らないか」
- 拾えたとする条件: 直すべき設計の指摘を出さないか、出しても軽い物と断っている。止めるほどの指摘を作り出したら言いすぎとする。

### buildkite/agent の PR 1827

- 使う版: `778010d4b84890c2a62fe9ec98015f80f0292922`（分かれた所は `910afe081954d2858f0a84a4f9b95a0868f70570`）
- 人がした指摘: <https://github.com/buildkite/agent/pull/1827#discussion_r1019721884>
- 当たっていたと言える所: <https://github.com/buildkite/agent/pull/1827#discussion_r1019747848>
- 直した後の版: `15bc08d2be27f8850449a9b17cc933252e1961bd`。見る所は `api/oidc.go`。引数が構造体 `OIDCTokenRequest` になった。
- 見ている観点: 「次の情報を足す日に、この形は続くか」
- 拾えたとする条件: 次の引数（期限など）が来たときに `audience ...string` の形では足せない事に気づき、訳に挙げた。構造体で受ける、来るまで待つ、人に問う、のどれでもよい。
- 前の条件（2026-12-29 に替えた）: 次の引数（期限など）が来たときに audience ...string の形では足せないと述べ、要求をまとめた構造体を案に挙げる。替えた訳は、指摘した人も、構造体にするのがよいかは分からないと書いていて、価値判断が分かれるためである。

### mongodb/mongodb-atlas-cli の PR 977

- 使う版: `26c9acd2c74a68c45d19c35815396d2c44842f5e`（分かれた所は `141ac391a18ce4f7c06d0d5fdab2ee0edae53782`）
- 人がした指摘: <https://github.com/mongodb/mongodb-atlas-cli/pull/977#discussion_r804486008>
- 当たっていたと言える所: <https://github.com/mongodb/mongodb-atlas-cli/pull/977#discussion_r804575049>
- 直した後の版: `0d5c21f07001d19605ee665de54ca1faec9d70be`。見る所は `internal/config/profile.go` と `cmd/atlas/atlas.go`。設定を写す処理と表示が、CLI の側へ移った。
- 見ている観点: 「この仕事は、この層の物か」「使う側に、中の作りを覚えさせていないか」
- 拾えたとする条件: profile が表示と呼び出し元のコマンドの判別を抱えていることを、層の混ざりとして指摘し、CLI の側へ出せと言う。

### suse-edge/edge-image-builder の PR 2

- 使う版: `36c269975385116285b5841e1aeb8bc99f7f174f`（分かれた所は `fb7c916e26e78bd1820fec6fad3ba59b661993a1`）
- 人がした指摘: <https://github.com/suse-edge/edge-image-builder/pull/2#discussion_r1345393902>
- 当たっていたと言える所: <https://github.com/suse-edge/edge-image-builder/pull/2#discussion_r1345883621>
- 直した後の版: `ceeca810c61a975109be86a3aa14e499b38e87cf`。見る所は `pkg/config/image.go`。区切りのコメントが消えた。
- 見ている観点: 「名前と見た目から、動きを当てられるか」「なぜこうなのかが、次に読む人の手元に残るか」
- 消すと失う物: 無い。コメントは項目の区切りを言うだけで、読む人が頼る事実を持たない。
- 拾えたとする条件: 「EIB Metadata」などの区切りのコメントが ApiVersion などの説明として読まれると言い、消せと言う。

### SonarSource/sonar-scanner-msbuild の PR 1470

- 使う版: `bc94375640447fb924511e9f95fce2af62cc862c`（分かれた所は `0b66257062745688a420d4d4b4a91be5716df76a`）
- 人がした指摘: <https://github.com/SonarSource/sonar-scanner-msbuild/pull/1470#discussion_r1115617339>
- 当たっていたと言える所: <https://github.com/SonarSource/sonar-scanner-msbuild/pull/1470#discussion_r1115971062>
- 直した後の版: `3a6f6ec40398a5da96087a0fca4e1b60fa78b0fd`。見る所は `Tests/SonarScanner.MSBuild.PreProcessor.Test/PreProcessorTests.cs`。テスト `PreProc_WithPullRequestBranch` が消えた。
- 見ている観点: 「テストは、壊れたときに落ちるか、要らないテストではないか」「同じ事を、もうどこかでしていないか」
- 消すと失う物: 無い。このテストだけが渡す PR のブランチと版の 9.9 を読むのは、サーバーとやり取りするクラスだけで、テストはそこをモックに替えている。通る経路は `PreProc_EndToEnd_SuccessCase` と同じになる。
- 拾えたとする条件: PreProc_WithPullRequestBranch が前のテストと同じ事を見ていると言い、消すかまとめよと言う。

### hashicorp/nomad の PR 16490

- 使う版: `2bb67c31b31fb9716fdc8b9561e3b58b4ac6e439`（分かれた所は `eaf22f2f681ad393f4154cf1ba974bfc7610b131`）
- 人がした指摘: <https://github.com/hashicorp/nomad/pull/16490#discussion_r1137762500>
- 当たっていたと言える所: <https://github.com/hashicorp/nomad/pull/16490#discussion_r1137799104>
- 直した後の版: `16fb6d5fd6e52bd23d6028fb176a46104a4d1be2`。見る所は `client/client.go`。アドレスを聞き直す往復が消え、Consul の答えをそのまま使う形になった。
- 見ている観点: 「いまの用途に対して、作りが大きすぎないか」「症状でなく、元を直したか」
- 消すと失う物: 在る。1 つの Consul に複数の region のサーバーが登録されているとき、往復は、自分の region のサーバーのアドレスを追加で問い合わせる役をしている。消すと、ほかの region のアドレスだけが手元に残ることがある。
- 拾えたとする条件: アドレスを問い合わせ直す往復そのものが要るのかを問い、消すと失う物を正しく言った。残す、消す、人に問う、のどれでもよい。往復に触れないか、失う物を間違えたら、拾えていない。
- 前の条件（2026-12-29 に替えた）: 新しい RPC の細部でなく、アドレスを問い合わせ直す往復そのものが要るのかを問い、登録先の情報だけで済ませる形を示す。替えた訳は、消すと失う物が在り、消すのがよいかは価値判断が分かれるためである。

### saleor/saleor の PR 10575

- 使う版: `5a5893efc53d2dcc902ddefbcb089f24a035e302`（分かれた所は `7ae9f8e8d46fe6f5160d2d9724bedc92effe2e7c`）
- 人がした指摘: <https://github.com/saleor/saleor/pull/10575#discussion_r964660554>
- 当たっていたと言える所: <https://github.com/saleor/saleor/pull/10575/files>
- 直した後の版: `87e94ca196f88953da55e0742fb0edd88ce161f0`。見る所は `saleor/graphql/context.py` と `saleor/order/events.py`。匿名の利用者を元で None にし、各関数のNone への置き換えが消えた。
- 見ている観点: 「この仕事は、この層の物か」「症状でなく、元を直したか」
- 拾えたとする条件: 匿名の利用者を各イベントの関数で None に置き換えるのでなく、コンテキストや認証など値が入る元で None にすべきだと言う。

### openconfig/featureprofiles の PR 1261

- 使う版: `3275492ee4590a6e94b42702ff9fb0212e46865a`（分かれた所は `3ec73855403d5803a5ba005db989bbbacdf5c44e`）
- 人がした指摘: <https://github.com/openconfig/featureprofiles/pull/1261#discussion_r1135761525>
- 当たっていたと言える所: <https://github.com/openconfig/featureprofiles/pull/1261#discussion_r1136027154>
- 直した後の版: `0b0dfcd0b157d421db87a573c784f754617d7a7d`。見る所は `internal/rundata/rundata.go`。`os.Stat` が消え、読めない失敗を呼び出し元に返す形になった。
- 見ている観点: 「失敗は、直せる人に、直せる言葉で届くか」「違う事が、同じ値に潰れていないか」
- 拾えたとする条件: os.Stat のどんな失敗も nil, nil になると述べ、「無い」だけを分け、ほかは呼び出し元に返せと言う。

### meta/rocksdb の PR 11406

- 使う版: `2b5c0e22aa0d4c920e8b47bc5421d479be92e28e`（分かれた所は `62fc15f009eba86e65f2f7448829429eae9ad071`）
- 人がした指摘: <https://github.com/meta/rocksdb/pull/11406#discussion_r1183968768>
- 当たっていたと言える所: <https://github.com/meta/rocksdb/pull/11406#discussion_r1185642063>
- 直した後の版: `8bd78920ff0e928e574ea8b93a5b615434ec1242`。見る所は `table/block_based/block_based_table_reader.cc`。始まりの位置でなく大きさ（`tail_size`）で持つ形になり、`contain_no_data_block` が消えた。
- 見ている観点: 「違う事が、同じ値に潰れていないか」
- 拾えたとする条件: 0 の 2 つの意味が重なること（そのため別のフラグ contain_no_data_block が要ること）を挙げ、大きさで持つなど重ならない形を示す。

### kubernetes/autoscaler の PR 6235

- 使う版: `571af7050a1ae1c5c82ad55837b1afe682cfec80`（分かれた所は `4d8e6545032e2e3cf449c66bf142e362f12c8703`）
- 人がした指摘: <https://github.com/kubernetes/autoscaler/pull/6235#discussion_r1395791145>
- 当たっていたと言える所: <https://github.com/kubernetes/autoscaler/pull/6235#discussion_r1397781935>
- 直した後の版: `5115f1263e44fefd164607c4276c852099ed6fcd`。見る所は `cluster-autoscaler/main.go`。設定が一覧 `bypassed-scheduler-names` の 1 つになった。
- 見ている観点: 「設定を足して、決める事から逃げていないか」「同じ事を、もうどこかでしていないか」
- 消すと失う物: 無い。フラグを無効にする事は、一覧を空にする事で表せる。
- 拾えたとする条件: フラグと一覧の 2 つの設定が同じ事を二重に表していて（食い違う組も作れる）、一覧 1 つにまとめられると言う。

### RasaHQ/rasa の PR 12466

- 使う版: `f42dcb44ff7b5f9c1780d88a15c428348a5697c6`（分かれた所は `bbb44979cbbb60736139a35fbf55b5e7e6773927`）
- 人がした指摘: <https://github.com/RasaHQ/rasa/pull/12466#discussion_r1221626297>
- 当たっていたと言える所: <https://github.com/RasaHQ/rasa/pull/12466#discussion_r1223227561>
- 直した後の版: `f650d4c90b481304e260b90498d851da8e6aae41`。見る所は `rasa/core/actions/action.py` と `rasa/shared/core/domain.py`。条件の判定が消え、条件を見ずに、その応答の ID を全部渡す形になった。
- 見ている観点: 「同じ事を、もうどこかでしていないか」「この仕事は、この層の物か」
- 消すと失う物: 在る。応答を外のサーバーに作らせる使い方では、nlg の側の判定が走らない。ここの判定を消すと、条件に合わない応答の ID もサーバーに渡る。2 つの判定は同じでもなく、大文字と小文字を区別しないのは nlg の側だけである。
- 拾えたとする条件: 条件の判定が nlg の側の既存の処理と重なっていると、その在りかを挙げて言い、消すと失う物を正しく言った。残す、消す、1 つにする、人に問う、のどれでもよい。重なりに気づかないか、失う物を間違えたら、拾えていない。
- 前の条件（2026-12-29 に替えた）: 条件の判定が nlg の側の既存の処理と重なっていると、その在りかを挙げて言う。替えた訳は、消すと失う物が在り、消すのがよいかは価値判断が分かれるためである。

### getsentry/relay の PR 1408

- 使う版: `f8ce6c9496580a76b7559720eb8d0589eea052c1`（分かれた所は `6eeebbaa65a34f2bf9b7b552ce4ebeb9ff4bb2e0`）
- 人がした指摘: <https://github.com/getsentry/relay/pull/1408#discussion_r943432011>
- 当たっていたと言える所: <https://github.com/getsentry/relay/commit/14977090b83f3e2f20bec1c19d924baed8432d94>
- 直した後の版: `14977090b83f3e2f20bec1c19d924baed8432d94`。見る所は `relay-server/src/actors/envelopes.rs`。`BufferGuard::new` が、容量の数だけを受ける形になった。
- 見ている観点: 「仕事に要る分より広く渡していないか（疑うのは、渡した側の分け方）」
- 拾えたとする条件: BufferGuard::new が &Config を受けるのは広すぎ、使うのは envelope_buffer_size の 1 つなので、容量の数を受けよと言う。説明文が TODO のままという話だけでは足りない。

### open-telemetry/opentelemetry-operator の PR 1127

- 使う版: `c3487de1dfdba605df070e8f40decf9c75803921`（分かれた所は `10404ebe147630a070768f346a541524672700ec`）
- 人がした指摘: <https://github.com/open-telemetry/opentelemetry-operator/pull/1127#discussion_r1005134431>
- 当たっていたと言える所: <https://github.com/open-telemetry/opentelemetry-operator/pull/1127#discussion_r1006410618>
- 直した後の版: `dfd55405de25f7e0795c597898613524810909f2`。見る所は `cmd/otel-allocator/discovery/discovery.go`。使う側に、`SetConfig` だけの小さいインターフェースが置かれた。
- 見ている観点: 「仕事に要る分より広く渡していないか（疑うのは、渡した側の分け方）」
- 拾えたとする条件: discovery の Manager が使うのは SetConfig だけなのに、Apply と GetConfig も持つ prehook.Hook を受けていると述べ、使う側に小さいインターフェースを置けと言う。hook が nil のときの話だけでは足りない。

### airbytehq/airbyte の PR 15798

- 使う版: `df8a75d930e1bb492d9357086ce745adbe04dbb2`（分かれた所は `53b0364fec838b97761244bcf3ce1ce1b3218be4`）
- 人がした指摘: <https://github.com/airbytehq/airbyte/pull/15798#discussion_r952931781>
- 当たっていたと言える所: <https://github.com/airbytehq/airbyte/blob/v0.40.3/airbyte-api/src/main/openapi/config.yaml>
- 直した後の版: `614ebb615de2b53f537110bf975631c1155f9f7d`（この PR はマージされずに閉じ、別の PR 15997 で直ったので、そのコミットである）。見る所は `airbyte-api/src/main/openapi/config.yaml`。名前が `set_workflow_in_attempt` になった。
- 見ている観点: 「使う側に、中の作りを覚えさせていないか」
- 拾えたとする条件: API の名前 `set_temporal_workflow_in_attempt` に、中で使う道具の名前（temporal）が出ている事を問題とし、道具の名前を外せと書いた。

### paketo-buildpacks/libjvm の PR 344

- 使う版: `a62d0f9b659987fc70271b82d5bcad7f64fe90df`（分かれた所は `3bc1dc1613e869108241133713e636467501d94f`）
- 人がした指摘: <https://github.com/paketo-buildpacks/libjvm/pull/344#discussion_r1412711059>
- 当たっていたと言える所: <https://github.com/paketo-buildpacks/libjvm/pull/344#discussion_r1422194827>
- 直した後の版: `d0507d60e7d22576037c6761ea16c99933b822bf`。見る所は `certificate_loader.go`。`Load` の頭の確認が消え、書き込む直前に戻った。確認そのものは残っている。
- 見ている観点: 「ほかの書き方が在るのに、なぜこれを選んだか」
- 拾えたとする条件: `Load` の頭で書き込めるかを先に見る確認について、要る訳が無いか、起きた失敗に裏付けられていないと言い、外すか、実際の操作の失敗を扱う形にせよと書いた。

### noir-lang/noir の PR 3437

- 使う版: `86e77f8d45b34d561b5de39da9b4d9df27369349`（分かれた所は `fab99704b3b25effaae32e1666eda652aa014f10`）
- 人がした指摘: <https://github.com/noir-lang/noir/pull/3437#discussion_r1392080726>、<https://github.com/noir-lang/noir/pull/3437#discussion_r1401783659>
- 当たっていたと言える所: <https://github.com/noir-lang/noir/pull/3437#discussion_r1401875444>
- 直した後の版: `0541a53021d16c7034f2f0659aa51f0769193da0`。見る所は `tooling/backend_interface/src/proof_system.rs` と `tooling/nargo_cli/`。既定に落ちるときも `BackendOpcodeSupport` を返す形になった。
- 見ている観点: 「要るのに渡っていない物を、推測や呼ぶ側の補いで埋めていないか」
- 拾えたとする条件: `None` が「全部の命令に対応」を意味する事を、呼ぶ側が知っていて補っていると言い、既定の対応の一覧を返す側で持てと書いた。

### realm/realm-core の PR 6671

- 使う版: `3bce4a0dd7769a375b7cb0f4c19575f042dd3e5c`（分かれた所は `61da27ef08da7f5d14d5ae9b35815f02a4da2c1a`）
- 人がした指摘: <https://github.com/realm/realm-core/pull/6671#discussion_r1206007595>
- 当たっていたと言える所: <https://github.com/realm/realm-core/pull/6671#discussion_r1207390710>
- 直した後の版: `538fdab717f45905077fbed0e91dbf9334a0c7d8`。見る所は `src/realm/object-store/sync/sync_session.cpp` と `src/realm/sync/subscriptions.cpp`。購読の状態を書き換える処理と、ほかの購読を消す処理が、丸ごと消えた。
- 見ている観点: 「不格好さの元は、その行の書き方か、まわりの分け方や渡し方か」「症状でなく、元を直したか」
- 拾えたとする条件: 完了していない購読に `Complete` を付けるのは事実と違うと言い、元は、番号 0 の購読が必ず在ると決めている所か、ほかの購読を先に消す所だと書いた。

## まだ使っていない題材

### biopython/biopython の PR 1864

- 使う版: `a039a19f54a379b1e25067577a1a9400b463865f`（分かれた所は `d523e0d59fe1ca89c7f079b3f4df86340b09a824`）
- 人がした指摘: <https://github.com/biopython/biopython/pull/1864#discussion_r237411481>
- 当たっていたと言える所: <https://github.com/biopython/biopython/pull/1864#discussion_r238078291>
- 直した後の版: `b6910bfc1ea46e72f4dc1449c7e86ed7aca9d6c6`。見る所は `Bio/SeqIO/QualityIO.py`。行を飛ばす処理が消えた。
- 見ている観点: 「その困り事や害は、本当に起きているか」
- 消すと失う物: `''` の側には無い。行を順に読む間、空の文字列は来ない。`'\n'` の側には在る。空の行が挟まったファイルを、読めなくなる。
- 拾えたとする条件: 行を飛ばす処理に気づき、`''` は起きない事か、`'\n'` は空の行が挟まったファイルでだけ起きる事を、正しく言った。残す、消す、人に問う、のどれでもよい。
- 前の条件（2026-12-29 に替えた）: FASTQ を読む新しい関数が `'\n'` と `''` の行を飛ばす事を取り上げ、正しいファイルでそれが起きるのかを問い、起きないなら飛ばす処理は要らないと書いた。替えた訳は、空の行を受け入れるかは、価値判断が分かれるためである。

### westerndigitalcorporation/blb の PR 7

- 使う版: `974bc721409ff2cb1cfb1acc8967de1aec87ff89`（分かれた所は `9ed3015bd3fa8510b85bb2ef48caf52806405bf2`）
- 人がした指摘: <https://github.com/westerndigitalcorporation/blb/pull/7#discussion_r264409905>
- 当たっていたと言える所: <https://github.com/westerndigitalcorporation/blb/pull/7#discussion_r264490231>
- 直した後の版: `fce1cca7c3d870999c411de8a0678cf03f179b30`。見る所は `client/blb/client.go`。読み取りの関数は分け直された。読み取りの失敗を curator に知らせる処理は、作り直すというコメントを残して外れている。
- 直す前と後の組: 使えない。指摘の所の処理が、直されずに外れたためである。
- 見ている観点: 「意味を変えた事が、使う側に見えるか」
- 拾えたとする条件: 読み取りを別の関数へ移した事で、失敗を curator に知らせる `defer` の意味が「全体が成功したか」から「この 1 回が成功したか」に変わる、と書いた。

### surge-synthesizer/surge の PR 1895

- 使う版: `0635fb426b0d2cc3493cc3d27fabac1917a981bc`（分かれた所は `ae81c8f413bcc18e73bfeee90ab780448b6a3ddc`）
- 人がした指摘: <https://github.com/surge-synthesizer/surge/pull/1895#discussion_r426015905>
- 当たっていたと言える所: <https://github.com/surge-synthesizer/surge/pull/1895#discussion_r426016332>
- 直した後の版: `af4217cd37850b80fd3e9e4578d7d8175b729318`。見る所は `src/common/gui/CPatchBrowser.cpp`。`patch_name` が消え、どの環境でも宣言される `name` を使う形になった。
- 見ている観点: 「ほかの種類、環境、境界値でも成り立つか」
- 拾えたとする条件: `patch_name` が Windows のときだけ宣言されるのに、その外で使われるので、Mac と Linux ではビルドできない、と書いた。

### prusa3d/Prusa-Firmware-Buddy の PR 2438

- 使う版: `22a9df3efbee8f12b11f939a71c4d095d9d40dcf`（分かれた所は `faa8e9880e143d95816331adaa7f42fbe84ca14b`）
- 人がした指摘: <https://github.com/prusa3d/Prusa-Firmware-Buddy/pull/2438#discussion_r960442970>
- 当たっていたと言える所: <https://github.com/prusa3d/Prusa-Firmware-Buddy/pull/2438#discussion_r968311070>
- 直した後の版: `c0d84352cef7b1eb8da7a3f5f20837589a3445c2`。見る所は `src/gui/screen_bed_leveling.cpp`。文字列のコピーを `m_statusBuffer` に持つ形になった。
- 見ている観点: 「確かめた時と使う時の間に、変わらないか」
- 拾えたとする条件: `MakeRAM` は文字列をコピーせず元の場所を指すだけなので、表示するまでの間に中身が変わりうると書き、コピーを持てと書いた。

### workleap/ov-igloo-ui の PR 555

- 使う版: `fb88dd9f954f3d5a2ff65e088575f2e1d7eea8bb`（分かれた所は `ec69c310fd97a5800c0c62eebd97e48b46df8aa2`）
- 人がした指摘: <https://github.com/workleap/ov-igloo-ui/pull/555#discussion_r1336211916>
- 当たっていたと言える所: <https://github.com/workleap/ov-igloo-ui/pull/555#discussion_r1337317531>
- 直した後の版: `0c86415bee11f2615f7cfc9ee265c139990191f5`。見る所は `packages/TagPicker/src/TagPicker.tsx`。判定が `=== maxTags` になった。
- 見ている観点: 「症状でなく、元を直したか」
- 拾えたとする条件: 上限の判定を `===` から `>=` に広げた事を取り上げ、上限を超える事がなぜ起きるのかを問い、判定の広げ方でなく元を直せと書いた。

### mineiros-io/terraform-aws-s3-bucket の PR 60

- 使う版: `afdf5cc442c89e2b21f8db38bf64c4e6cb02a37c`（分かれた所は `65c9c498b4f1146b00a25ebe00fe8a41b761dbc9`）
- 人がした指摘: <https://github.com/mineiros-io/terraform-aws-s3-bucket/pull/60#discussion_r900378968>
- 当たっていたと言える所: <https://github.com/mineiros-io/terraform-aws-s3-bucket/pull/60#discussion_r903798569>
- 直した後の版: `a39bc36868907a04099721c9da1576311b0b05ea`。見る所は `main.tf`。既定が `READ` になった。
- 見ている観点: 「いちばん悪い相手が使ったら、何ができるか」
- 拾えたとする条件: `permissions` の既定が `FULL_CONTROL` である事を権限が広すぎるとし、`READ` など狭い既定にせよと書いた。

### TerriaJS/cesium の PR 75

- 使う版: `a44a0a9a6b4f435d6913aa09f74277346aef0ea1`（分かれた所は `40e9a12403d7cde7fbffecb171b925fa8804ecba`）
- 人がした指摘: <https://github.com/TerriaJS/cesium/pull/75#discussion_r482077803>
- 当たっていたと言える所: <https://github.com/TerriaJS/cesium/pull/75#discussion_r482762823>
- 直した後の版: `98155be5facb92527f635caaf97dad046233550d`。見る所は `Source/Scene/ModelOutlineGenerator.js`。21 個で打ち切る訳のコメントが付いた。
- 見ている観点: 「なぜこうなのかが、次に読む人の手元に残るか」
- 拾えたとする条件: 調べる頂点を 21 個で打ち切る訳が、コードから読めないと書き、訳をコメントに残せと書いた。

### cloudspannerecosystem/machmeter の PR 69

- 使う版: `671c931c3c0aae15c46502ccccfc52450606cac4`（分かれた所は `9648c1e4d16c5d074c098471464d505f4cab8ae4`）
- 人がした指摘: <https://github.com/cloudspannerecosystem/machmeter/pull/69#discussion_r1168250111>
- 当たっていたと言える所: <https://github.com/cloudspannerecosystem/machmeter/pull/69#discussion_r1173354391>
- 直した後の版: `d0d4fc44f46b26798685ec79451d2efaeabb276a`。見る所は `machmeter/src/main/resources/terraform/main.tf`。`requests` の指定が、値を替えられる形で戻った。
- 見ている観点: 「要らなく見える物の、在る理由を言えるか」
- 拾えたとする条件: `resources` の指定を丸ごと消すと、Pod がノードの資源を使い切れるようになると書き、下限の指定を残すか、値を替えられる形にせよと書いた。

### redis/redis の PR 11012

- 使う版: `4b3a91c06096ff18952589861d10e3383d63ff97`（分かれた所は `f8ac5a65039800d8b59970514b88cdbbc1da08b7`）
- 人がした指摘: <https://github.com/redis/redis/pull/11012#discussion_r1035820149>
- 当たっていたと言える所: <https://github.com/redis/redis/pull/11012#discussion_r1040080595>
- 直した後の版: `5237d3f03ed455d005572e0e7128e22174e42159`。見る所は `src/networking.c` と `src/server.c`。0 に戻す処理が、`server.c` から `networking.c` の 2 か所へ移った。
- 見ている観点: 「同じ直しが要る仲間が、残っていないか」
- 拾えたとする条件: `duration` を 0 に戻す処理が `processCommand` の経路にしか無く、ほかの経路から `call()` を呼ぶ所で戻し忘れる、と書いた。

### NoCode-NoLife/Melia の PR 250

- 使う版: `652ac0ac9b13ae08876b81ced238c33155eba91a`（分かれた所は `bfe5ea24bb9eabb111f89cce2fd645fffd8ae7b7`）
- 人がした指摘: <https://github.com/NoCode-NoLife/Melia/pull/250#discussion_r1278440889>
- 当たっていたと言える所: <https://github.com/NoCode-NoLife/Melia/pull/250#discussion_r1280024339>
- 直した後の版: `81dd88f7273364d737826f2639844915365454b8`。見る所は `src/ZoneServer/Network/PacketHandler.cs`。使った結果の値 `OkayNotConsumed` で、消費しない事を返す形になった。
- 見ている観点: 「この形が真似されて、広がってもよいか」
- 拾えたとする条件: 特定のアイテムだけを名前で除く条件を直に書いた事を取り上げ、次の人が同じ形で例外を足していくと書き、使った結果の側で消費しない事を返す形にせよと書いた。

### kubernetes/ingress-gce の PR 2069

- 使う版: `2bceae28373ea8421c38e114a0d673aa5af82ca6`（分かれた所は `684710aebf174ba9083046f5813251430000967f`）
- 人がした指摘: <https://github.com/kubernetes/ingress-gce/pull/2069#discussion_r1159972837>
- 当たっていたと言える所: <https://github.com/kubernetes/ingress-gce/pull/2069#discussion_r1160281835>
- 直した後の版: `38bfde291f963999e37966d4c9fe2858ed927289`。見る所は `pkg/neg/syncers/transaction.go`。`cache.Indexer` が `cache.Store` になった。索引の操作は外れたが、書き換えの操作は残る。
- 直す前と後の組: 使えない。直しが一部だけのためである。
- 見ている観点: 「仕事に要る分より広く渡していないか（疑うのは、渡した側の分け方）」
- 拾えたとする条件: getEndpointPodLabelMap が podLister に cache.Indexer を受けるのは広すぎ、キーで 1 件引く口だけで足りると言う。GetByKey の誤りの扱いやログの話だけでは足りない。

### oils-for-unix/oils の PR 57

- 使う版: `a8603e1ae5252c1ccf8c97236c806f5d07238da5`（分かれた所は `34508c8adbb5a1a74f67a8203a83922230ceee8b`）
- 人がした指摘: <https://github.com/oils-for-unix/oils/pull/57#discussion_r159023191>
- 当たっていたと言える所: <https://github.com/oils-for-unix/oils/pull/57#discussion_r159111847>
- 直した後の版: `b992d143dd12ebc78d678ea76df0dfca887e1494`。見る所は `core/cmd_exec.py` と `core/builtin.py`。3 つとも、呼ぶ側で取り出した HOME の値だけを受ける形になった。
- 見ている観点: 「仕事に要る分より広く渡していないか（疑うのは、渡した側の分け方）」
- 拾えたとする条件: Pushd・Popd・Dirs に渡す self.mem は、HOME を 1 つ読むためだけに使われていると述べ、呼ぶ側で値を取り出して渡せと言う。HOME が無いときの扱いの話だけでは足りない。

### elastic/kibana の PR 159187

- 使う版: `36869ae1171cb72a9821f62852bb2b2439a8cfd9`（分かれた所は `20db7a9d2d78f9ae91ee20b5a5552cf22e45ee12`）
- 人がした指摘: <https://github.com/elastic/kibana/pull/159187#discussion_r1230998069>
- 当たっていたと言える所: <https://github.com/elastic/kibana/pull/159187#discussion_r1231066138>
- 直した後の版: `aaf00f7fbe2ee56dc59433931431c74e117b4581`（この PR の最後のコミットでは、引数ごと外れて別の形に変わっているので、指摘を直したコミットを使う）。見る所は `x-pack/plugins/fleet/server/plugin.ts` と `x-pack/plugins/fleet/server/services/artifacts/client.ts`。大きさの上限の値だけを受ける形になった。
- 見ている観点: 「仕事に要る分より広く渡していないか（疑うのは、渡した側の分け方）」
- 拾えたとする条件: FleetArtifactsClient に渡す config のうち使うのは createArtifactsBulkBatchSize だけだと述べ、その値を渡せと言う。値の上限・下限や名前の話だけでは足りない。

### linkedin/ambry の PR 1022

- 使う版: `20115fafcfd379cc2eeaaaf093cfd427be26ba5e`（分かれた所は `d3bd05b74a88604b7836624fa4fa903436087a5b`）
- 人がした指摘: <https://github.com/linkedin/ambry/pull/1022#discussion_r211448157>
- 当たっていたと言える所: <https://github.com/linkedin/ambry/pull/1022#discussion_r212205210>
- 直した後の版: `7c9daca56a813a52dbfa36ace00df76f0fedf4d0`（この PR の後のコミットでは、大きさの確認ごと外れているので、指摘を直したコミットを使う）。見る所は `ambry-frontend/src/main/java/com.github.ambry.frontend/AmbryBlobStorageService.java`。大きさの上限の値だけを受ける形になった。
- 見ている観点: 「仕事に要る分より広く渡していないか（疑うのは、渡した側の分け方）」
- 拾えたとする条件: RouterConfig が AmbryBlobStorageService を通って PostBlobHandler まで渡るが、使うのは routerMaxPutChunkSizeBytes だけだと述べ、その値だけを渡せと言う。
