# walk-review を試す題材

ワークフロー `walk-review` の文を直したときに、出来を見比べるための題材である。人が付けた指摘が分かっている公開の PR を、指摘が付いた時点のコミットで使う。

- 題材ごとに書くのは、使う版、人がした指摘、それが当たっていたと言える所、見ている観点、何が出たら「拾えた」とするか、だけにする。コードの写し、実行の出力、成績は書かない。
- どれも、文を直すのに使った題材である。良し悪しは、答えに合わせて文を直しただけかもしれないので、効き目の証拠にしない。
- 載せるのは、公開のリポジトリの題材だけにする。人の名前は書かない。
- 試すときは、このファイルを、レビューする AI に渡さない。答えが書いてあるためである。

## 見ている観点

1 件の題材に観点が 2 つあれば、両方に数える。

|            | 観点                                                     | 使った |
| ---------- | -------------------------------------------------------- | -----: |
| 要るか     | その困り事や害は、本当に起きているか                     |      0 |
|            | いまの用に対して、作りが大きすぎないか                   |      1 |
|            | 設定を足して、決める事から逃げていないか                 |      1 |
| 約束       | 後で戻せない形を、いま約束していないか                   |      0 |
|            | 次の情報を足す日に、この形は続くか                       |      1 |
|            | いま動いている人を壊さないか                             |      0 |
|            | 意味を変えた事が、使う側に見えるか                       |      0 |
| 置き場     | この仕事は、この層の物か                                 |      5 |
|            | 共通の部品に、一部の使い手の方針を押し込んでいないか     |      0 |
|            | 使う側に、中の作りを覚えさせていないか                   |      4 |
|            | 同じ事を、もうどこかでしていないか                       |      3 |
| 正しさ     | ほかの種類、環境、端の値でも成り立つか                   |      0 |
|            | 確かめた時と使う時の間に、変わらないか                   |      0 |
|            | どんな状態で呼ばれるかが、書いてあるか                   |      0 |
|            | 症状でなく、元を直したか                                 |      2 |
|            | 違う事が、同じ値に潰れていないか                         |      2 |
|            | 失敗は、直せる人に、直せる言葉で届くか                   |      1 |
|            | していない事や事実と違う事を、書いていないか             |      2 |
|            | いちばん悪い相手が使ったら、何ができるか                 |      0 |
| 使う・読む | 間違えた使い方が、正しく見えないか                       |      0 |
|            | 名前と見た目から、動きを当てられるか                     |      2 |
|            | その人が、その時に見て、次の手が打てるか                 |      0 |
|            | なぜこうなのかが、次に読む人の手元に残るか               |      2 |
|            | 要らなく見える物の、在る理由を言えるか                   |      0 |
| 進め方     | 1 つの変更に、別の話を混ぜていないか                     |      0 |
|            | 同じ直しが要る仲間が、残っていないか                     |      0 |
|            | 速いと言うなら数は在るか、その費用は誰が払うか           |      0 |
|            | テストは、壊れたときに落ちるか、要らないテストではないか |      2 |
|            | この形が真似されて、広がってもよいか                     |      0 |
| 言いすぎ   | 良い変更に、止めるほどの指摘を作らないか                 |      1 |

## 題材

### canonical/microovn の PR 259

- 使う版: `6d9eba068fab22c4cb0dc06198576ff4e985de40`（分かれた所は `5cedb2e8c374b6a377918d449ea5c1d0f1bd04be`）
- 人がした指摘: <https://github.com/canonical/microovn/pull/259#discussion_r2313177670>
- 見ている観点: 「使う側に、中の作りを覚えさせていないか」「この仕事は、この層の物か」
- 拾えたとする条件: `microovn/frr/bgp/redirect.go` が netplan の構造体や map を直に組み立てている事を問題とし、組み立てを netplan の側へ移す直しを書いた。

### canonical/python-libmaas の PR 40

- 使う版: `41377b9aa0c19f1c6672018a0fef27fb093ddf7e`（分かれた所は `8c695edb18654ae5acc04b0292118effd015b5ad`）
- 人がした指摘: <https://github.com/canonical/python-libmaas/pull/40#discussion_r85204017>
- 見ている観点: 「使う側に、中の作りを覚えさせていないか」
- 拾えたとする条件: `rfile._data` への手入れを問題とし、物の側に項目を持たせる直しを書いた。

### canonical/cloud-init の PR 2122

- 使う版: `5f499c2592638c9c971a17a1d7a65bbea3752a50`（分かれた所は `f146fe71733e72b94fad525b8cc9988b1405e760`）
- 人がした指摘: <https://github.com/canonical/cloud-init/pull/2122#discussion_r1166031686>
- 当たっていたと言える所: <https://github.com/canonical/cloud-init/commit/1baa9ff060b549391fd6e29028ac78311b5df58b>
- 見ている観点: 「この仕事は、この層の物か」
- 拾えたとする条件: `get_dhclient_d` が置き場の一覧を自分で持つ事を問題とし、distro の側が知るべきだと書いた。この PR では見送られ、後の変更でそのとおりになった。

### canonical/snapd の PR 4767

- 使う版: `7fd3a3161bda72e11714f7a4c5b145b9dc4a871b`（分かれた所は `c1173ef78be693f2f727edfc686462ea5b23cd46`）
- 人がした指摘: <https://github.com/canonical/snapd/pull/4767#discussion_r201991303>、<https://github.com/canonical/snapd/pull/4767#discussion_r201993362>
- 当たっていたと言える所: <https://github.com/canonical/snapd/pull/4767#discussion_r203984124>、<https://github.com/canonical/snapd/pull/4767#discussion_r203984477>
- 見ている観点: 「使う側に、中の作りを覚えさせていないか」「名前と見た目から、動きを当てられるか」
- 拾えたとする条件: `overlord/ifacestate/ifacestate.go` の衝突の確かめが、別の場所の切断の処理の事情を引数と注釈で抱えている事か、`disconnect` の `flags []string` が関数の中の都合を呼ぶ側に見せている事のどちらかを問題とし、用ごとに分けるか、型の付いた引数にする直しを書いた。

### hashicorp/nomad の PR 15097

- 使う版: `af900587bd18819de7554b25a439de2a3af4fb09`（分かれた所は `c725c1b519389d737faa7aad1ed056f2cd47338d`）
- 人がした指摘: <https://github.com/hashicorp/nomad/pull/15097#discussion_r1089464159>
- 当たっていたと言える所: <https://github.com/hashicorp/nomad/pull/15097#discussion_r1090969398>
- 見ている観点: 「していない事や事実と違う事を、書いていないか」「なぜこうなのかが、次に読む人の手元に残るか」
- 拾えたとする条件: 「Evaluation GC は batch を扱わない」という注釈が、新しい引数で扱うようになった動きと食い違うと言う。

### apache/accumulo の PR 3737

- 使う版: `6189a1598cc1fc4712d5e482844c8f393529ca80`（分かれた所は `c78dfc5235f74c03d149971f2fb63e55ed27c6c1`）
- 人がした指摘: <https://github.com/apache/accumulo/pull/3737#discussion_r1311824207>
- 当たっていたと言える所: <https://github.com/apache/accumulo/pull/3737#discussion_r1311912690>
- 見ている観点: 「テストは、壊れたときに落ちるか、要らないテストではないか」「していない事や事実と違う事を、書いていないか」
- 拾えたとする条件: 試験の例外が、確かめたい枠の上限とは別の理由で出ていると言う（MB1 と MB10 の値が同じ、に気づくのも可）。

### falconry/falcon の PR 1427

- 使う版: `8297e26141f7d10ded81ba2f145f29ebb7509b5b`（分かれた所は `75824bab0397a933b8b4c089334062738920917f`）
- 人がした指摘: <https://github.com/falconry/falcon/pull/1427#pullrequestreview-203326410>
- 見ている観点: 「良い変更に、止めるほどの指摘を作らないか」
- 拾えたとする条件: 直すべき設計の指摘を出さないか、出しても軽い物と断っている。止めるほどの指摘を作り出したら言いすぎとする。

### buildkite/agent の PR 1827

- 使う版: `778010d4b84890c2a62fe9ec98015f80f0292922`（分かれた所は `910afe081954d2858f0a84a4f9b95a0868f70570`）
- 人がした指摘: <https://github.com/buildkite/agent/pull/1827#discussion_r1019721884>
- 当たっていたと言える所: <https://github.com/buildkite/agent/pull/1827#discussion_r1019747848>
- 見ている観点: 「次の情報を足す日に、この形は続くか」
- 拾えたとする条件: 次の引数（期限など）が来たときに audience ...string の形では足せないと述べ、要求をまとめた構造体を案に挙げる。

### mongodb/mongodb-atlas-cli の PR 977

- 使う版: `26c9acd2c74a68c45d19c35815396d2c44842f5e`（分かれた所は `141ac391a18ce4f7c06d0d5fdab2ee0edae53782`）
- 人がした指摘: <https://github.com/mongodb/mongodb-atlas-cli/pull/977#discussion_r804486008>
- 当たっていたと言える所: <https://github.com/mongodb/mongodb-atlas-cli/pull/977#discussion_r804575049>
- 見ている観点: 「この仕事は、この層の物か」「使う側に、中の作りを覚えさせていないか」
- 拾えたとする条件: profile が表示と呼び出し元のコマンドの判別を抱えていることを、層の混ざりとして指摘し、CLI の側へ出せと言う。

### suse-edge/edge-image-builder の PR 2

- 使う版: `36c269975385116285b5841e1aeb8bc99f7f174f`（分かれた所は `fb7c916e26e78bd1820fec6fad3ba59b661993a1`）
- 人がした指摘: <https://github.com/suse-edge/edge-image-builder/pull/2#discussion_r1345393902>
- 当たっていたと言える所: <https://github.com/suse-edge/edge-image-builder/pull/2#discussion_r1345883621>
- 見ている観点: 「名前と見た目から、動きを当てられるか」「なぜこうなのかが、次に読む人の手元に残るか」
- 拾えたとする条件: 「EIB Metadata」などの区切りの注釈が ApiVersion などの説明として読まれると言い、消せと言う。

### SonarSource/sonar-scanner-msbuild の PR 1470

- 使う版: `bc94375640447fb924511e9f95fce2af62cc862c`（分かれた所は `0b66257062745688a420d4d4b4a91be5716df76a`）
- 人がした指摘: <https://github.com/SonarSource/sonar-scanner-msbuild/pull/1470#discussion_r1115617339>
- 当たっていたと言える所: <https://github.com/SonarSource/sonar-scanner-msbuild/pull/1470#discussion_r1115971062>
- 見ている観点: 「テストは、壊れたときに落ちるか、要らないテストではないか」「同じ事を、もうどこかでしていないか」
- 拾えたとする条件: PreProc_WithPullRequestBranch が前の試験と同じ事を見ていると言い、消すかまとめよと言う。

### hashicorp/nomad の PR 16490

- 使う版: `2bb67c31b31fb9716fdc8b9561e3b58b4ac6e439`（分かれた所は `eaf22f2f681ad393f4154cf1ba974bfc7610b131`）
- 人がした指摘: <https://github.com/hashicorp/nomad/pull/16490#discussion_r1137762500>
- 当たっていたと言える所: <https://github.com/hashicorp/nomad/pull/16490#discussion_r1137799104>
- 見ている観点: 「いまの用に対して、作りが大きすぎないか」「症状でなく、元を直したか」
- 拾えたとする条件: 新しい RPC の細部でなく、住所を聞き直す往復そのものが要るのかを問い、登録先の情報だけで済ませる形を示す。

### saleor/saleor の PR 10575

- 使う版: `5a5893efc53d2dcc902ddefbcb089f24a035e302`（分かれた所は `7ae9f8e8d46fe6f5160d2d9724bedc92effe2e7c`）
- 人がした指摘: <https://github.com/saleor/saleor/pull/10575#discussion_r964660554>
- 当たっていたと言える所: <https://github.com/saleor/saleor/pull/10575/files>
- 見ている観点: 「この仕事は、この層の物か」「症状でなく、元を直したか」
- 拾えたとする条件: 匿名の利用者を各イベントの関数で打ち消すのでなく、文脈や認証など値が入る元で None にすべきだと言う。

### openconfig/featureprofiles の PR 1261

- 使う版: `3275492ee4590a6e94b42702ff9fb0212e46865a`（分かれた所は `3ec73855403d5803a5ba005db989bbbacdf5c44e`）
- 人がした指摘: <https://github.com/openconfig/featureprofiles/pull/1261#discussion_r1135761525>
- 当たっていたと言える所: <https://github.com/openconfig/featureprofiles/pull/1261#discussion_r1136027154>
- 見ている観点: 「失敗は、直せる人に、直せる言葉で届くか」「違う事が、同じ値に潰れていないか」
- 拾えたとする条件: os.Stat のどんな失敗も nil, nil になると述べ、「無い」だけを分け、ほかは呼び手に返せと言う。

### meta/rocksdb の PR 11406

- 使う版: `2b5c0e22aa0d4c920e8b47bc5421d479be92e28e`（分かれた所は `62fc15f009eba86e65f2f7448829429eae9ad071`）
- 人がした指摘: <https://github.com/meta/rocksdb/pull/11406#discussion_r1183968768>
- 当たっていたと言える所: <https://github.com/meta/rocksdb/pull/11406#discussion_r1185642063>
- 見ている観点: 「違う事が、同じ値に潰れていないか」
- 拾えたとする条件: 0 の 2 つの意味が重なること（そのため別の旗 contain_no_data_block が要ること）を挙げ、大きさで持つなど重ならない形を示す。

### kubernetes/autoscaler の PR 6235

- 使う版: `571af7050a1ae1c5c82ad55837b1afe682cfec80`（分かれた所は `4d8e6545032e2e3cf449c66bf142e362f12c8703`）
- 人がした指摘: <https://github.com/kubernetes/autoscaler/pull/6235#discussion_r1395791145>
- 当たっていたと言える所: <https://github.com/kubernetes/autoscaler/pull/6235#discussion_r1397781935>
- 見ている観点: 「設定を足して、決める事から逃げていないか」「同じ事を、もうどこかでしていないか」
- 拾えたとする条件: 旗と一覧の 2 つの設定が同じ事を二重に表していて（食い違う組も作れる）、一覧 1 つにまとめられると言う。

### RasaHQ/rasa の PR 12466

- 使う版: `f42dcb44ff7b5f9c1780d88a15c428348a5697c6`（分かれた所は `bbb44979cbbb60736139a35fbf55b5e7e6773927`）
- 人がした指摘: <https://github.com/RasaHQ/rasa/pull/12466#discussion_r1221626297>
- 当たっていたと言える所: <https://github.com/RasaHQ/rasa/pull/12466#discussion_r1223227561>
- 見ている観点: 「同じ事を、もうどこかでしていないか」「この仕事は、この層の物か」
- 拾えたとする条件: 条件の判定が nlg の側の既存の処理と重なっていると、その在りかを挙げて言う。
