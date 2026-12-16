# arsenal

仕事をワークフローにして AI に回させ、使うほど貯まる武器庫

Claude Code の会話で「arsenal で、〜して」と頼むと、決まった手順（ワークフロー）で AI が作業し、結果を会話に返す。

貯まる物の芯は、AI に何に目を向けさせるかを書いた観点で、`arsenal/prompts/core/` に置く。動かすモデルと道具に合わせる文は `arsenal/prompts/adapters/` に分けてあり、モデルや道具を替えたら書き直す側である。

![実行の再生の画面。deep-review を、arsenal 自身の変更に動かした実行を、後から途中まで進めた所。左上に流れの図、左下にステップごとの状態、右に選んだステップの AI に渡った文と発言、下に時間軸](docs/replay.png)

上は、arsenal 自身の変更を `deep-review` でレビューした実行を、終わった後に再生した画面である。どのステップが動いているかが流れの図の上で分かり、右に、そのステップの AI に渡った文と、AI の発言が時刻の順に並ぶ（[使い方の手引きの「実行を再生する」](docs/usage.md#実行を再生する)）。

## できる事

Claude Code の会話で、「arsenal で、この変更をレビューして」のように頼む。変更のレビューなど、決まった手順の作業を頼める。

ワークフローの一覧は `arsenal/weapons/` にあり、それぞれの頼み方、返る物、読むだけか書き換えるかは、定義（`arsenal/weapons/<名前>.yaml`）の `description` にある。会話からの入口のスキル（`skills/<名前>/SKILL.md`）は、この全文を本文に写して作る。Claude Code の会話で `/arsenal:` と打つと、候補に出る。

### 返る物の例

![deep-review の中と、返る物。変更を、目（観点ごとのレビュー）が並んで見る。判定が、指摘を実物で確かめて原因ごとに束ねる。返るのは、原因ごとのまとまり（重さ、直し方、元の指摘）、その上の根、誤りと分かって外した指摘](docs/review-result.svg)

根は、いくつかのまとまりに共通する元の原因である。`deep-review` は、図の 3 つ（まとまり、根、外した指摘）より先に、変更の苦しい所（指摘が集まる所）と、まとまりが変更の大きさの割に多いか（多ければ、その訳）を返す。返る形の正本は、`arsenal/components/step-judge.yaml` の `output_format` である。

## 動く仕組み

![頼んでから結果が返るまで。1 会話で頼む、2 arsenal が起動する、3 Archon がワークフローを動かし、ステップごとに AI が仕事をする、4 結果が会話に返る](docs/how-it-runs.svg)

- 会話からの入口は、ワークフローと同じ名前のスキル（例: `/arsenal:deep-review`）である。ほかのワークフローが呼ぶ部品だけのワークフローには、入口が無い（どれが当たるかは、入口のスキルを作るコード `engine/entry/entry.ts` の頭）。会話の AI が、頼み方に合うスキルを選び、いつも、いまの作業ツリーで動かす（`--no-worktree`）。
- スキルは、起動スクリプト（`engine/launch/arsenal.ts`）を通して Archon（ワークフロー実行ツール）を動かす。起動スクリプトは、呼び出し元の Claude Code の設定がワークフローの中の AI に入らないようにする、ただ 1 つの入口である（[起動スクリプトの仕様](docs/specs/launch.md)）。
- 貯まるのは、ワークフローと、それを組み立てるステップと部品（AI に渡す文）である（[足し方の手引き](CONTRIBUTING.md)）。
- 対応している AI のツールは、Claude Code だけである。レビューの目の一部は、Claude Code に同梱のスキル（`simplify`、`security-review`）と pr-review-toolkit に乗る。作りは Claude Code に縛られない方針で、頼る所は [方式設計書の 8.4](docs/design.md#84-ai-のツールに縛られない作り) に、替えるときの作業は [入れ替えの作業](docs/replacing.md) にある。

## 入れる

次の物が要る。どれも、自動では入れない。Archon、Claude の認証、ブラウザの入れ方と確かめ方の細部は、[使い方の手引きの「必要なもの」](docs/usage.md#必要なもの)にある。

| 物                     | 要る時          | 版の正本         |
| ---------------------- | --------------- | ---------------- |
| [bun](https://bun.sh/) | いつも          | `.bun-version`   |
| Archon                 | いつも          | `ARCHON_VERSION` |
| Claude の認証          | いつも          | —                |
| pr-review-toolkit      | `deep-review`   | —                |
| Chrome 系のブラウザ    | `design-review` | —                |

1. arsenal を入れる。端末で次の 2 行を打つ。1 行目でプラグインの一覧 [raiki61/claude-plugins](https://github.com/raiki61/claude-plugins) を足し、2 行目で入れる。

   ```sh
   claude plugin marketplace add raiki61/claude-plugins
   claude plugin install arsenal@raiki61
   ```

2. `deep-review` が使う pr-review-toolkit（Anthropic の公式の一覧にあるプラグイン）を入れる。ステップがこの名前で指すので、一覧も `claude-plugins-official` の名前のまま足す（環境によって、既定の一覧の名前が違う）。

   ```sh
   claude plugin marketplace add anthropics/claude-plugins-official
   claude plugin install pr-review-toolkit@claude-plugins-official
   ```

3. Claude Code にログインしておく。ログインの形によっては、その認証が会話から起動スクリプトに届かない。届かないときの手当ては、[使い方の手引きの「Claude の認証」](docs/usage.md#claude-の認証)にある。

4. Archon は、初めて頼んだときに入れればよい（次の「[使う](#使う)」の手順 1）。先に入れるなら、[使い方の手引きの「Archon」](docs/usage.md#archon)の 1 行を打つ。

## 使う

1. レビューしたいリポジトリで Claude Code の会話を開き、「arsenal で、この変更をレビューして」と頼む。
   - 初めては、Archon が無いので、`launch: version-mismatch` で止まる（決まった動きである）。出力に、Archon を入れる 1 行が出るので、端末でそのまま打ってから、もう一度頼む。
   - Archon の初めの設定（Claude 用のプロバイダーの導入）は、会話の AI が打つ。
2. 起動すると、会話の AI が裏で終わりを待つ。待つ間も、同じ会話でほかの事を頼める。
3. 終わると、結果が会話に返る。

ワークフローに渡す物（見る画面、撮る場面、見る範囲、変更の目的など）は、会話の AI が、足りなければ聞く。

頼む前に、[使い方の手引きの「使うときに知っておく事」](docs/usage.md#使うときに知っておく事)を読む。かかる時間と費用、見る範囲、書き換える物、外へ出る物がある。止まったら、[使い方の手引きの「動かないとき」](docs/usage.md#動かないとき)を見る（`Credential preflight failed` なら、起動スクリプトに Claude の認証が届いていない）。

## 文書

入れた後に使うときは [使い方の手引き](docs/usage.md) を、arsenal に足すときは [足し方の手引き](CONTRIBUTING.md) を読む。文書の一覧と、それぞれが何を書く文書かは、[開発ルールの「文書の受け持ちと書き方」](docs/rules.md#17-文書の受け持ちと書き方) にある。

## 足す・直す

不具合と頼みは、[issue](https://github.com/raiki61/arsenal/issues) に書く。ワークフローなどを足すか直すときの手順は、[足し方の手引き](CONTRIBUTING.md) にある。

## ライセンス

[MIT](LICENSE)
