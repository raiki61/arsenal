# リポジトリの設定

GitHub のリポジトリ（arsenal）の設定と、そう設定した理由をまとめた文書である。設定を変えるときは、この文書と下の 2 つのファイルを同じ PR で直し、マージしてから GitHub に適用する。

- [`.github/repo-settings.json`](../.github/repo-settings.json): マージ方式など、リポジトリ全体の設定。
- [`.github/rulesets/main.json`](../.github/rulesets/main.json): main ブランチの保護ルール（ルールセット）。

GitHub は、この 2 つのファイルを自動では読まない。適用は、末尾の手順で人が行う。

## 設定の狙い

main を、いつでも動く状態に保つ。人も AI も、main を直接書き換えない。変更は必ず PR を通り、1 つの PR が main の 1 つのコミットになる。

## リポジトリ全体の設定

| 設定 | 値 |
|---|---|
| squash マージ | 有効 |
| マージコミット | 無効 |
| リベースマージ | 無効 |
| squash のコミットメッセージ | PR のタイトルと本文 |
| マージ後のブランチの自動削除 | 有効 |
| PR のブランチを更新するボタン | 有効 |

- **マージ方式を squash だけにする理由**: main の履歴が「1 PR = 1 コミット」になる。AI が作業中に作る細かいコミットが main に残らない。問題が起きたときは、PR 単位で 1 コミットを取り消せば戻せる。
- **コミットメッセージを PR のタイトルと本文にする理由**: 何を、なぜ変えたかは PR に書く。それがそのまま main の履歴に残る。
- **ブランチを自動で削除する理由**: マージ済みのブランチが残り続けるのを防ぐ。

## main の保護ルール

| ルール | 内容 |
|---|---|
| PR を必須にする | main は PR 経由でだけ変更できる |
| マージ方式 | squash だけ |
| 必要な承認の数 | 0 |
| force push | 禁止 |
| ブランチの削除 | 禁止 |
| 一直線の履歴 | 必須 |
| ルールを迂回できる人 | なし |

- **PR を必須にする理由**: ワークフローの中の AI が、main に直接 push できないようにする。CI と人の確認を、必ず通す。
- **承認の数を 0 にする理由**: オーナー 1 人で使うリポジトリで、GitHub は自分の PR を自分で承認できない。1 以上にすると、誰もマージできなくなる。マージするかどうかは、オーナーがマージの操作で決める。
- **迂回できる人を置かない理由**: 例外の経路があると、AI が動かす作業がそこを通るおそれがある。

## まだ入れていない設定

- **必須チェックと、「最新の main に追従してからマージ」**: CI ができてから足す。GitHub では、この 2 つは 1 組の設定である。CI がない状態で足すと、どの PR もマージできなくなる。足した後は、マージ直前の main と統合した状態で CI が通った PR だけがマージされる。
- **マージキュー**: 使えない。2026-12-06 に、マージキューのルールを GitHub の API で作成しようとしたところ、このリポジトリでは無効なルールとして拒否された。個人所有のリポジトリが対象外のためと考えられる。1 人で使い、同時に進む PR が少ないうちは、上の「最新の main に追従してからマージ」で同じ効果が得られる。待ち時間が目立つようになったら、リポジトリを組織に移してマージキューを使うかを、その時点で判断する。

## 適用の手順

リポジトリの管理者が、リポジトリのルートで実行する。

```sh
gh api -X PATCH repos/{owner}/{repo} --input .github/repo-settings.json
gh api -X POST repos/{owner}/{repo}/rulesets --input .github/rulesets/main.json
```

ルールセットをすでに作成している場合は、2 行目の代わりに、ルールセットの ID を指定して更新する。

```sh
gh api repos/{owner}/{repo}/rulesets --jq '.[] | "\(.id) \(.name)"'
gh api -X PUT repos/{owner}/{repo}/rulesets/<ID> --input .github/rulesets/main.json
```

適用した後に、現在の設定がファイルと一致しているかを確認する。

```sh
gh api repos/{owner}/{repo} --jq '{allow_squash_merge, allow_merge_commit, allow_rebase_merge, delete_branch_on_merge}'
gh api repos/{owner}/{repo}/rulesets/<ID> --jq '.rules[].type'
```
