# arsenal

仕事をワークフローにして AI に回させ、使うほど貯まる武器庫

Claude Code の会話で「arsenal で、〜して」と頼むと、決まった手順（ワークフロー）で AI が作業し、結果を会話に返す。

貯まる物の芯は、AI に何に目を向けさせるかを書いた観点で、`arsenal/prompts/core/` に置く。動かすモデルと道具に合わせる文は `arsenal/prompts/adapters/` に分けてあり、モデルや道具を替えたら書き直す側である。

![実行の再生の画面](docs/replay.png)

上は、arsenal 自身の変更を `deep-review` でレビューした実行を、終わった後に再生した画面である。左上の流れの図で、どのステップが動いているかが分かり、左下にステップごとの状態、下に時間軸が並ぶ。右には、選んだステップの AI に渡った文と、AI の発言が時刻の順に並ぶ（[使い方の手引きの「実行を再生する」](docs/usage.md#実行を再生する)）。

## できる事

Claude Code の会話で、「arsenal で、この変更をレビューして」のように頼む。変更のレビューなど、決まった手順の作業を頼める。

ワークフローの一覧は `arsenal/weapons/` にあり、それぞれの頼み方、返る物、読むだけか書き換えるかは、定義（`arsenal/weapons/<名前>.yaml`）の `description` にある。Claude Code の会話で `/arsenal:` と打つと、ワークフローの名前が候補に出る。

### 返る物の例

![deep-review の中と、返る物の図](docs/review-result.svg)

`deep-review` では、変更を、目（観点ごとのレビュー）が並んで見る。判定が、指摘を実物で確かめて原因ごとに束ねる。返るのは、図のとおり、原因ごとのまとまり、いくつかのまとまりに共通する元の原因（根）、誤りと分かって外した指摘などである。返る欄は、`arsenal/components/step-judge.yaml` の `output_format` にある。そこで番号になっている指摘は、全文に戻って返り、判定が使い漏らした指摘などの欄（`misplaced`。`arsenal/scripts/attach-findings.ts` の頭）が付く。

## 動く仕組み

![頼んでから結果が返るまでの図](docs/how-it-runs.svg)

会話で頼むと、arsenal が起動し、Archon（ワークフロー実行ツール）がワークフローを動かして、ステップごとに AI が仕事をする。結果は会話に返る。

- 会話からの入口は、ワークフローと同じ名前のスキル（例: `/arsenal:deep-review`）である。ほかのワークフローが呼ぶ部品だけのワークフローには、入口が無い。会話の AI が、頼み方に合うスキルを選び、いつも、いまの作業ツリーで動かす（`--no-worktree`）。
- スキルは、起動スクリプト（`engine/launch/arsenal.ts`）を通して Archon を動かす。起動スクリプトは、呼び出し元の Claude Code の設定がワークフローの中の AI に入らないようにする、ただ 1 つの入口である（[起動スクリプトの仕様](docs/specs/launch.md)）。
- 貯まるのは、ワークフローと、それを組み立てるステップと部品（AI に渡す文）である。
- 対応している AI のツールは、Claude Code だけである。レビューの目の一部は、Claude Code に同梱のスキルと pr-review-toolkit に乗る。作りは Claude Code に縛られない方針で、頼る所は [方式設計書の 8.4](docs/design.md#84-ai-のツールに縛られない作り) に、替えるときの作業は [入れ替えの作業](docs/replacing.md) にある。

## 入れる

次の物が要る。どれも、自動では入れない。

| 物                     | 要る時          | 版の正本         |
| ---------------------- | --------------- | ---------------- |
| [bun](https://bun.sh/) | いつも          | `.bun-version`   |
| Archon                 | いつも          | `ARCHON_VERSION` |
| 対応する OS と CPU     | いつも          | `ARCHON_VERSION` |
| Claude の認証          | いつも          | —                |
| pr-review-toolkit      | `deep-review`   | —                |
| Chrome 系のブラウザ    | `design-review` | —                |

- ワークフローの中で動く AI は、会話の Claude とは別に起動する Claude Code である。会話の Claude が動いていても、その Claude Code から使える認証が無ければ、ワークフローは動かない（クラウドの会話では、コンテナの中の Claude Code がログインしていないことがある。`claude auth status` で確かめられる）。
- Archon を入れられる OS と CPU は、`ARCHON_VERSION` の 3 行目からに名前（`archon-<OS>-<CPU>`）がある物だけである。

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

3. Claude Code にログインしておく。認証が会話から起動スクリプトに届かないときの手当ては、[使い方の手引きの「Claude の認証」](docs/usage.md#claude-の認証)にある。

4. Archon を入れる。arsenal を入れた後に初めて頼むと、起動が `launch: version-mismatch` で止まり、Archon を入れる 1 行（arsenal の場所を埋めた物）を出す。それを端末でそのまま打ち、もう一度頼む。先に入れるなら、[使い方の手引きの「Archon」](docs/usage.md#archon)の 1 行を打つ。

## 使う

1. レビューしたいリポジトリで Claude Code の会話を開き、「arsenal で、この変更をレビューして」と頼む。
   - Archon の初めの設定（Claude 用のプロバイダーの導入）は、会話の AI が打つ。
2. 起動すると、会話の AI が裏で終わりを待つ。待つ間も、同じ会話でほかの事を頼めるが、結果が返るまで、使う人も会話の AI も、いまの作業ツリーのファイルを変えない（[使い方の手引きの「使うときに知っておく事」](docs/usage.md#使うときに知っておく事)）。
3. 終わると、結果が会話に返る。

ワークフローに渡す物（見る画面、撮る場面、見る範囲、変更の目的など）は、会話の AI が、足りなければ聞く。

頼む前に、[使い方の手引きの「使うときに知っておく事」](docs/usage.md#使うときに知っておく事)を読む。止まったら、[使い方の手引きの「動かないとき」](docs/usage.md#動かないとき)を見る。

## 文書

- [使い方の手引き](docs/usage.md): 入れた後に使うときに読む。
- [足し方の手引き](CONTRIBUTING.md): arsenal にワークフローなどを足すときに読む。
- [方式設計書](docs/design.md): arsenal の作りと、そう決めた訳。

## 足す・直す

不具合と頼みは、[issue](https://github.com/raiki61/arsenal/issues) に書く。脆弱性は issue に書かず、[セキュリティの方針](SECURITY.md)の窓口で非公開で知らせる。足すか直すときは、[足し方の手引き](CONTRIBUTING.md) の手順で PR にする。

## ライセンス

[MIT](LICENSE)
