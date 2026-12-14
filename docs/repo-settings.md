# リポジトリの設定

GitHub のリポジトリ（arsenal）の設定について、そう設定した理由をまとめた文書である。設定の値は、次のファイルが正本で、この文書には写さない。JSON にはコメントを書けないので、理由だけをここに書く。

- [`.github/repo-settings.json`](../.github/repo-settings.json): マージ方式など、リポジトリ全体の設定。
- [`.github/rulesets/main.json`](../.github/rulesets/main.json): main ブランチの保護ルール（GitHub のルールセットという機能）。
- [`.github/actions-permissions.json`](../.github/actions-permissions.json): GitHub Actions で使える action の制限。

GitHub は、これらのファイルを自動では読まない。設定を変えるときは、PR でファイルとこの文書を直し、マージしてから、末尾の手順で適用する。

## 設定の狙い

main を、いつでも動く状態に保つ。人も AI も、main を直接書き換えない。変更は必ず PR を通り、検査に通ったものだけが入る。1 つの PR が、main の 1 つのコミットになる。

## リポジトリ全体の設定の理由

- **マージ方式を squash だけにする**: main の履歴が「1 PR = 1 コミット」になる。AI が作業中に作る細かいコミットが、main に残らない。問題が起きたときは、1 コミットを取り消せば戻せる。
- **コミットメッセージを PR のタイトルと本文にする**: 何を、なぜ変えたかは PR に書く。それがそのまま main の履歴に残る。
- **マージ後にブランチを自動で削除する**: マージ済みのブランチが残り続けるのを防ぐ。
- **Wiki を無効にする**: 文書は、リポジトリの `docs/` にだけ置く。使わない置き場を残さない。
- **依存する道具の脆弱性の通知と、修正の PR の自動作成を有効にする**（Dependabot）: 版を上げる PR は月 1 回にしている（`.github/dependabot.yml`）。脆弱性の修正は、それを待たずに受け取る。
- **シークレットスキャンと、push の時点で止める保護を有効にする**: 公開リポジトリなので、トークンや鍵が入った commit を、入る前に止め、入った物は通知で知る。
- **説明文**: README の見出しの次の行と同じ文にする。

## main の保護ルールの理由

- **PR を必須にする**: ワークフローの中の AI が、main に直接 push できないようにする。検査を、必ず通す。人の確認は、GitHub では強制していない（次の項）。
- **必要な承認の数を 0 にする**: オーナー 1 人で使うリポジトリで、GitHub は自分の PR を自分で承認できない。1 以上にすると、誰もマージできなくなる。マージするかどうかは、オーナーがマージの操作で決める。このため、書き込みの権限を持つ主体なら、検査に通った PR を誰でもマージできる。ワークフローの中の AI がオーナーの権限で動く間は、AI もマージできる。arsenal は、これを「ワークフローは、外へ出す操作をしない」という決まり（[開発ルールの 3.5](rules.md#35-ワークフローは外へ出す操作をしない)）で防ぐ。GitHub の側で強制するには、AI を別の主体で動かして、承認を必須にする必要がある。どの主体で動かすかは、呼び出し元が決める。
- **必須チェックを `ci` の 1 つだけにする**: `ci` は、CI のほかのジョブの結果をまとめて判定するジョブである（`.github/workflows/check.yml`）。GitHub は、条件で飛ばされたジョブを成功として扱う。個々のジョブを必須にすると、飛ばされたときにマージできてしまう。
- **`ci` の結果の送り元を、GitHub Actions に限る**（`integration_id`）: 限らないと、書き込みの権限を持つ主体が、同じ名前の成功の結果を API で送るだけで、必須チェックを満たせる。
- **最新の main に追従してからマージする**: マージ直前の main と統合した状態で、検査に通ったものだけが入る。別々に通った変更が、合わさって壊れるのを防ぐ。
- **force push とブランチの削除を禁止し、履歴を一直線にする**: main の履歴を、後から書き換えられないようにする。
- **ルールを迂回できる人を置かない**: 例外の経路があると、AI が動かす作業がそこを通るおそれがある。

## GitHub Actions の設定の理由

- **action を、コミットの SHA で固定することを強制する**: タグは、後から別のコミットに付け替えられる。固定していない action を使う GitHub Actions のワークフローは、GitHub が実行時に失敗させる。検査で見つけるより確実なので、設定で強制している。

## 入れていない設定

- **マージキュー**: 使えない。2026-12-06 に、マージキューのルールを GitHub の API で作成しようとしたところ、このリポジトリでは無効なルールとして拒否された。[GitHub の文書](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue)のとおり、マージキューは組織が所有するリポジトリでだけ使え、このリポジトリは個人の所有である。「最新の main に追従してからマージする」で、同じ効果を得ている。同時に進む PR が増えて、追従のやり直しの待ち時間が目立つようになったら、リポジトリを組織に移してマージキューを使うかを、その時点で判断する。

## 適用の手順

リポジトリの管理者が、リポジトリのルートで実行する。

```sh
gh api -X PUT repos/{owner}/{repo}/vulnerability-alerts
gh api -X PATCH repos/{owner}/{repo} --input .github/repo-settings.json
gh api repos/{owner}/{repo}/rulesets --jq '.[] | "\(.id) \(.name)"'
gh api -X PUT repos/{owner}/{repo}/rulesets/<ID> --input .github/rulesets/main.json
gh api -X PUT repos/{owner}/{repo}/actions/permissions --input .github/actions-permissions.json
```

ルールセットが無い場合は、3〜4 行目の代わりに、作成する。

```sh
gh api -X POST repos/{owner}/{repo}/rulesets --input .github/rulesets/main.json
```

適用した後は、GitHub の実際の設定が、ファイルと同じかを確かめる。GitHub は、ファイルに無い項目を既定値で足すことがある。設定を変える PR を出すときにも、突き合わせる。
