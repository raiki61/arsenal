<!--
PR の形。形は、この 1 つだけにする（開発ルール 1.4）。
構成と見出しは、Anthropic の公開リポジトリ（anthropics/claude-quickstarts）の PR の形から写した（オーナーの判断）。
  写したもの: Description、Testing、Additional Notes
  外したもの: Quickstart（写す元のリポジトリ専用の欄）、Screenshots（arsenal には画面が無い）、
              Type of Change（オーナー 1 人で、種類で PR を分けて扱う場面が無い。issue の形で Priority と Feature Category を外したのと同じ基準）、
              Testing のチェックボックス（自己申告で、合否の根拠にならない。合否は検査と CI で決める。開発ルール 5.2）
  足したもの: Owner action、Closes。オーナーは PR を読んで main に入れるかを決めるので、求められていることと閉じる issue を、
              探さずに見つけられるようにする。本文の中の決まった行ではなく見出しにしたのは、長い本文に埋もれず、書き忘れも空の見出しで分かるためである。
見出しと説明は英語、書く中身は日本語にする（オーナーの判断）。
コマンド（gh pr create）で作るときは、この形は適用されない。同じ見出しで本文を書く（開発ルール 1.2）。
-->

## Owner action

<!-- What the owner should do with this PR (review, decide, merge). Write "None" if nothing. -->

## Closes

<!-- "Closes #<number>" for each issue this PR finishes. "Refs #<number>" if it does not finish one. Write "None" if there are none. -->

## Description

<!-- Describe the changes you've made, and why. -->

## Testing

<!-- Describe the testing you've done (commands you ran and their results). -->

## Additional Notes

<!-- Add any additional context or notes about the changes. -->
