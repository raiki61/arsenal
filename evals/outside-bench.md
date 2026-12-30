# walk-review を外のベンチで測る

`walk-review`（変更の中をシナリオに沿ってたどるレビューのワークフロー。定義は `arsenal/weapons/walk-review.yaml`）が、世の中のレビューの道具と比べてどのくらい強いかを、公開のベンチで測る手順である。任意の手順で、指示文（プロンプト）の直しの良し悪しは、[walk-review を試す題材](walk-review.md#walk-review-を試す題材)で決める。

## いつ使うか

- ほかの道具との差の見当や、ベンチへの応募の手がかりが要るとき。費用が大きいので、何件かけるかは、下の「[費用と時間](#費用と時間)」の見込みを見せて、オーナーが決める。
- 指示文を直すたびには使わない。

## どれを使うか

- 主: [ReviewBench](https://github.com/review-bench/ReviewBench)（MIT）。公開の PR 219 件で、うち 25 件が試験用である。主な点（grounded）は、正解の表に無い指摘を計算に入れないので、指摘が多くても点が下がりにくい。外の道具が、実績なしで順位表に応募できる。
- 参考: [Code Review Bench](https://github.com/withmartian/code-review-benchmark) の offline（MIT。PR 50 件）は、正解に無い指摘を全部外れに数えるので、指摘の多い `walk-review` の点は低く出る。このベンチの手順 0（PR を GitHub の組織へ fork する手順）は、PR を公開してしまうので、しない。
- 参考: [AACR-Bench](https://github.com/alibaba/aacr-bench)（Apache-2.0）の v2.1 は、正解の多くを AI が書いている。人の指摘だけで見るなら、`dataset/v2.1/positive_samples.json` の `is_ai_comment` が `false` の物を使う。採点は、ファイルごとに照合し、正解に無い指摘を外れに数える。

## 守る事

- 正解（`golden/` と `corpus/test/findings.json`）を、レビューする AI に渡さない。レビューの前は、下の手順のとおり `corpus/` の題材の一覧だけを取り出し、正解は採点の前に取り出す。
- ベンチの中身（正解、PR の写し、採点の結果）を、このリポジトリに入れない。
- ベンチへの登録、ログイン、結果の送信、題材の PR へのコメントをしない。
- 落とした物は、新しい空のフォルダに置く。写しは要る版だけを浅く取り、1 件ずつ動かし、済んだら消す。

## 打つ順

要る物は、`git`、ログインした `gh`、`jq`、`bun`、Claude Code（`claude`）と、Claude 用のプロバイダーを入れた Archon（[使い方の手引きの「会話を使わずに動かす」](../docs/usage.md#会話を使わずに動かす)）である。認証が `claude` と起動スクリプトに届く端末で打つ（[使い方の手引きの「Claude の認証」](../docs/usage.md#claude-の認証)）。採点の AI には、順位表と同じ Claude Sonnet 5 を、手元の Claude Code から使う。ベンチの手順にある API キーと `npm ci` は、要らない。

1. ベンチを取り、採点のコードと題材の一覧だけを取り出す。`<arsenal>` は、このリポジトリの場所、`<作業の場所>` は、まだ無いフォルダの絶対パスである。レビューの結果は費用が掛かっていて、失うと痛いので、一時の置き場（`/tmp` など）と、このリポジトリの中は避ける。

   ```sh
   arsenal=<arsenal>
   work=<作業の場所>
   mkdir "$work" && cd "$work"
   mkdir bench findings prs
   git init -q bench.git && git -C bench.git fetch -q --depth 1 https://github.com/review-bench/ReviewBench 5ad59ee61bcf2030fe0318090d27d31cd2d466d4
   git -C bench.git archive FETCH_HEAD package.json scripts corpus/manifest.json corpus/test/test.json | tar -x -C bench
   judge=bench/node_modules/@earendil-works/pi-coding-agent
   mkdir -p "$judge" && cp "$arsenal/evals/claude-code-judge.ts" "$judge/index.ts"
   ```

   - この版（2026-12-28）で最後まで通した。版を替えると、正解と採点の仕方が変わり、前の点と比べられない。採点のコードが使う AI の部品の形が変わっていたら、`evals/claude-code-judge.ts` も直す。

2. かける PR を選ぶ。選び方を、結果を見る前に書いておく。正解の文は読まない。次は、試験用の一覧の `<番号>`（0 から数える）を 1 件取り出し、変更の目的の文書（題名と本文）を作る。PR ごとのフォルダに置き、同じ番号のフォルダが在れば止まる。端末を開き直したら、`arsenal`、`work`、`n`、`pr` を入れ直して続ける。

   ```sh
   n=<番号>
   pr=$work/prs/$n
   mkdir "$pr" && cd "$pr" &&
     jq ".[$n]" "$work/bench/corpus/test/test.json" > pr.json &&
     jq -r '"# \(.title)\n\n\(.body // "")"' pr.json > purpose.md
   ```

3. 写しを作る。ベンチの写しのリポジトリから、PR の始まりの版（base と head の分かれた所）と終わりの版（head。レビューに使う版）だけを取り、始まりの版の上に終わりの版の中身を 1 つの commit で乗せる。後の直しや PR の会話が、レビューする AI から見えないようにするためである。

   ```sh
   cd "$pr"
   mirror=review-bench/$(jq -r '.nwo | sub("/"; "_")' pr.json)
   head=$(jq -r .head pr.json)
   fork=$(gh api "repos/$mirror/compare/$(jq -r .base pr.json)...$head" --jq .merge_base_commit.sha)
   mkdir repo && cd repo && git init -q -b empty &&
     git fetch -q --depth 1 "https://github.com/$mirror" "$fork" "$head" &&
     git branch base "$fork" &&
     git checkout -q -b pr "$(git commit-tree "$head^{tree}" -p "$fork" -m change)"
   ```

4. 写しの中で `walk-review` をかけ、結果を取る。1 つ目のコマンドは、bun か Archon が読んで動きの変わるファイルが写しの根に在れば、名前を出して起動しない（bun は `bunfig.toml` の `preload` のコードを動かす）。出たら中を読み、害が無ければ `bun` から後だけを打ち、そうでなければ、その PR は外す。待ち方と、失敗したときの見方は、[使い方の手引きの「会話を使わずに動かす」](../docs/usage.md#会話を使わずに動かす)にある。

   ```sh
   ls -d bunfig.toml .env .env.local .env.development .env.development.local .archon 2>/dev/null | grep . ||
     bun "$arsenal/engine/launch/arsenal.ts" workflow try --workflow walk-review --no-worktree --no-queue --json --input against=base --input purpose="$pr/purpose.md"
   bun "$arsenal/engine/launch/arsenal.ts" workflow wait <実行 ID> --json --timeout 86400
   bun "$arsenal/engine/launch/arsenal.ts" workflow result <実行 ID> --project-of <実行 ID> --json > "$pr/result.json"
   ```

5. 結果を採点の形に直し、写しを消す。伝える事（`units`）と人への問い（`questions`）を、重さで絞らずに全部渡す。採点は同じファイルの指摘どうししか照合しないので、変換は、伝える事か問いの 1 件ごとに、その場所の並び（`places`）に出てくるファイルの 1 つずつへ、同じ文面の指摘を 1 件ずつ作る。変換が失敗したら、写しは残る。変換が知らせた、渡せなかった物、`walk-review` が問いかけたのに答えの出なかった原因、落ちた指摘は、控えておき、手順 6 の点に添える。ほかの PR もかけるなら、2 へ戻る。

   ```sh
   cd "$work" &&
     bun "$arsenal/evals/walk-review-to-findings.ts" "$pr" > "$pr/findings.json" &&
     mv "$pr/findings.json" "findings/$n.json" &&
     rm -rf "$pr/repo"
   ```

6. 全部の PR のレビューが済んだら、正解を取り出して採点する。正解は、採点のコードが読んだ後に消す。止まったら、同じ物をもう一度全部打つ（済んだ PR は飛ばされる）。

   ```sh
   cd "$work" && git -C bench.git archive FETCH_HEAD golden | tar -x -C bench
   (cd bench && RB_DELETE_GOLDEN_AFTER_LOAD=1 bun scripts/eval/eval.ts --candidate ../findings --provider claude-code --model claude-sonnet-5 --repo-dir ../judge-repos --output ../scoring/results.json)
   ```

   - 点は `scoring/results.json` に、指摘ごとの判定は `scoring/results.details.json` に出る。残す物をこのリポジトリの外へ写したら、`<作業の場所>` を消す。
   - 途中の表示の `tools: none` は、この採点の AI ではいつも出るので、コードを読まなかった印ではない。

## 点の読み方

- 順位に使うのは、重大度「高」だけの grounded の F1 である（適合率は `by_severity.high.grounded_precision`、再現率は `grounded_recall`。F1 は、その 2 つの調和平均で、結果のファイルには出ない）。全部の重大度の点（`overall`）も並べて出す。平均は、`macro` が PR ごと、`micro` が指摘ごとである。順位表は `macro` を使う（2026-12-29 に、公開の値を分数に直して確かめた）。順位表と比べるのは `macro` だけで、`micro` は参考に出す。F1 は、適合率の平均と再現率の平均から作る（PR ごとの F1 の平均ではない）。
- `walk-review` の重さ（`must`、`should`、`could`）を、ベンチの重大度へ当てる所は無い。指摘の重大度は、当たった正解の重大度か、正解に無ければ採点の AI の判断で決まる。
- grounded は、正解の表に無い指摘を数えない。表には外れ（`fp`）の印の指摘も在り、それに当たると適合率が下がる。augmented は、表に無い指摘を採点の AI が当たりか外れかに分けて数える。1 つの問題がいくつかのファイルに渡ると、そのファイルの数だけ数えられる。
- 照合は、同じファイルの指摘どうしだけでする。同じ問題を挙げても、正解と違うファイルに付けると、逃した事になる。逃した正解は、ほかのファイルの指摘に同じ物が無いかを読んで確かめる。
- 点だけで、直しの採否を決めない。正解に無い指摘は、`results.details.json` の `novel_tp` と `novel_fp` を、コードと突き合わせて本物かを見る。
- 公開の題材なので、モデルが答えを覚えている恐れが在る。正解の多くは AI が挙げた指摘で、同じ作り手のモデルを使う道具は、当たりやすいかもしれない。
- 採点の AI を順位表と替えたら、順位表の点とそのまま比べられない。同じモデルでも、この手順は Claude Code を通すので、順位表の点とは目安の比べに留める。
- 数件の点で、強さを語らない。「高」の正解は 1 件に数個か、1 つも無く、1 つの当たり外れで大きく動く。

## 費用と時間

2026-12-29 に、`walk-review`（main の `de59c0d`）を ReviewBench の 10 件にかけて測った。ドルは、API の値段での換算である。

| PR                                     | 変更行数 |  ドル |  時間 |
| -------------------------------------- | -------: | ----: | ----: |
| renedierking/LANdalf 88                |       24 |  5.56 |  5:06 |
| k1LoW/gh-copilot-review 9              |       54 |  2.67 |  3:44 |
| ardevd/jadx-collaboration 3            |       93 |  6.61 | 10:51 |
| brexhq/CrabTrap 15                     |      233 | 10.94 |  8:37 |
| sdsykes/fastimage 165                  |      424 |  7.76 |  7:25 |
| superyyrrzz/ForgeMap 106               |      465 |  4.60 |  6:21 |
| scotthamilton77/agents-config 1        |      717 |  8.62 |  8:07 |
| superhighfives/pika 200                |      720 | 10.74 |  9:42 |
| NCATSTranslator/translator-ingests 336 |      910 | 11.63 |  8:33 |
| vanyastaff/nebula 224                  |     4469 | 21.43 | 14:21 |

- 平均は、1 件 9.06 ドル、8.3 分である。jadx-collaboration は、機械のメモリが足りない間に動いた。
- 採点の AI の費用は、10 件で 16.22 ドルだった（指摘 328 件。`also` のファイルを渡さずに測った。渡すと指摘が 594 件になるので、費用も増える）。レビューの費用に足す。
- レビューの費用の見込みは、次のとおりである。費用は行数の約 0.3 乗に比例し、10 件と、手元の過去の 81 回の実行のどちらから出しても近い。`walk-review` かモデルが変わったら、測り直す。
  - ReviewBench の試験用 25 件を 1 回: 約 260 ドル。
  - ReviewBench の 219 件を 1 回: 約 2,400〜2,500 ドル。1 件ずつなら、約 34〜37 時間。
  - 順位表に載る応募（219 件を 3 回）: 約 7,200〜7,500 ドル。
