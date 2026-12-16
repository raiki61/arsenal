# セキュリティの方針

arsenal の脆弱性の知らせ方である。arsenal は、使う人の手元でコマンドを動かし、ワークフローによっては外のサービスに問い合わせる（どこが読むだけでないかは、[使い方の手引きの「使うときに知っておく事」](docs/usage.md#使うときに知っておく事)）。

## 対象の版

直すのは、GitHub の main ブランチの最新の状態だけである。古い版には直しを出さない。直しを受け取るには、arsenal の版を上げる（[使い方の手引きの「arsenal の版を上げる」](docs/usage.md#arsenal-の版を上げる)）。

## 知らせ方

脆弱性は、公開の issue、PR、議論に書かない。GitHub の private vulnerability reporting（[報告の画面](https://github.com/raiki61/arsenal/security/advisories/new)）で、非公開で知らせる。

- 書く物: 起こる事、起こす手順か、試しの入力、影響の範囲、使った arsenal と Archon（arsenal が動かすワークフロー実行ツール）の版。
- 返事と直しの時期は約束しない。オーナー 1 人で保守しているためである。直したら、報告の画面で知らせる。

脆弱性かどうか迷うときは、非公開で知らせてよい。脆弱性でない不具合と頼みは、[issue](https://github.com/raiki61/arsenal/issues) に書く。
