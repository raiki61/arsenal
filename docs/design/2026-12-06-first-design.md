# arsenal の最初の設計

- 書いた日: 2026-12-06
- 状態: 案（持ち主の決めを待つ所は「未解決の質問」に集めた）
- この文書が決めること: arsenal を何の上に、どの層に分けて作り、外の仕組みとどう線を引き、最初に何を workflow にし、何をどこに貯め、どう検証して main に入れるか。
- この文書が決めないこと: 実装。作るのは、この設計が main に入った後の別のタスクにする。

## 結論

1. 土台は Archon（ワークフロー実行のツール）の v0.18.0 に固定する（持ち主の決め）。takt（もう 1 つのワークフロー実行のツール）は実行の土台には使わず、指示文の部品の分け方だけを借りる。
2. Archon に依る書き物は `pack/` の 1 か所に閉じ込め、部品・観点・関門（合否を言うコード）は Archon の書き方を知らない形にする。Archon が互換を壊したら、直すのは `pack/` だけで済むようにし、その範囲を CI で数えて守る。
3. タスク管理（依頼・結果報告・持ち主への問い・ボード）は works-dispatch が持つ。arsenal は「workflow を回す側」に徹し、works-dispatch とは薄いつなぎ（`adapters/works-dispatch/`）1 つでつなぐ。arsenal は works-dispatch が無くても CLI だけで回る。
4. 最初に workflow にする仕事は、推す案では 2 本: (a) 自分の番の PR の深いレビュー（今の `/attention:my-turn-deep` の移譲）と、(b) arsenal 自身の小さな直し（issue から PR まで）。別案は「未解決の質問」に並べた。
5. 公開リポジトリ（このリポジトリ）に置くのは、誰の仕事にも使える部品・関門・型・作り物の試験の事例だけ。実行の記録・実際の PR から作った事例・持ち主の決めの帳面は、非公開の置き場に置く。
6. Archon に任せる物・他の仕組みから借りる物・自作する物を、図で色分けした（0 のセクション）。公開の工場（Archon の作り手の workflow のパック）からは問いの形・マージの関門・シャドウなど 10 の作りを借り、指示文に値を差し込む作りだけは借りない。
7. CI は GitHub Actions の標準のランナーで回し、action は commit SHA で固定する。GitHub のマージキューは個人の持ち物のリポジトリでは使えないので、「マージした後の形で試験を通してから入れる」という検証つきマージの考え方を、ブランチの保護の規則（最新の main に追いついたブランチだけを入れる）で借りる。

## 語

- 持ち主: このリポジトリの所有者。
- workflow: 仕事 1 種類の流れ。工程（ノード）と、そのつなぎ、人への問いを持つ。Archon では YAML で書く。
- パック（pack）: Archon が工程の定義を 1 組にして配る単位。
- 部品（facet）: AI に渡す指示文の部品。takt 風に、役（persona）・方針（policy）・知識（knowledge）・手順（instruction）・出力の形（output contract）の 5 種のファイルに分ける。
- 観点（check）: レビューや確かめで当てる見方 1 つ。部品の「知識」の 1 種として扱う。
- 関門（gate）: 合否を言うコード。AI ではなくコードと CI が言う。
- 問い（ask）: workflow が持ち主の判断を要するときに残す、選択肢と推す案つきの質問。Archon の `returns.asks` で出す。
- アセット: 使い回すために貯める物。部品・観点・関門・型（JSON Schema）・試験の事例・実行の記録・答え済みの決め。

## 背景

- 前の修正の工場 works-factory（<https://github.com/raiki61/works-factory>。2026-12-06 にアーカイブ）は、修正の依頼を工程で回す仕組みに絞って作り込んだ。土台の Archon が `outcome_field:` を消したことで、それを書いた定義が数十ファイル単位で読み込めなくなる所まで行った。工程ごとに指示文と検査を持たせたので、直した物が他の工程に効かず、指示文に値を差し込む口が数百か所に増えて部品が流れ専用に汚れた。
- arsenal は works-factory とは関係なく作る（持ち主の決め）。works-factory のコードも設定も引かず、読んで教訓だけを借りる。
- 持ち主の言葉: 「私のあらゆることをworkflow化する感じでしょ。taktとかarchonがやってるようなことの上に乗って私のアセットを蓄えていく場所でしょ。」「試すんじゃなくてもう本気で作っていくよ」

## 0. 任せる物・借りる物・自作する物

この文書の図は、次の 4 色で塗り分ける。

- 緑「任せる」: Archon がそのまま持つ機能。arsenal は使うだけで、書かない。
- 青「借りる」: 他の仕組みの作りを借りて、arsenal の中に書く物。借り元は、Archon の作り手の公開の工場（dynamous-community/archon-software-factory。以下「公開の工場」）・takt・Gas Town。
- 橙「自作」: arsenal が自分で考えて書く物。主に、前の工場の教訓から足した物。
- 灰「外」: arsenal の外の仕組み（works-dispatch）。

```mermaid
flowchart LR
  subgraph 任せる["任せる（Archon v0.18.0）"]
    direction TB
    a1["受け付けとアイテム"]
    a2["工程のつなぎ（バインディング）"]
    a3["人への問いと答え（returns.asks）"]
    a4["止まった工程の再開"]
    a5["実行の記録"]
    a6["PR のチェックの決着待ち（checks.settled）"]
  end
  subgraph 借りる["借りる（型を借りて arsenal に書く）"]
    direction TB
    b1["問いの形: 事実・選択肢・推す案（公開の工場）"]
    b2["マージの関門: 既定は毎回問う（公開の工場）"]
    b3["シャドウ: 新しい判定は記録だけ（公開の工場）"]
    b4["方針ファイル: 使う側が勝つ（公開の工場）"]
    b5["答え済みの決めを読み二度問わない（公開の工場）"]
    b6["見つけた別の仕事を積み、まとめて取り出す（公開の工場）"]
    b7["大きい仕事を割る・計画へ戻す（公開の工場）"]
    b8["工程ごとのモデルの推奨（公開の工場）"]
    b9["届けた物で測る物差し（公開の工場）"]
    b10["部品の 5 種の分け方（takt）"]
    b11["入れる前に試す検証つきマージ（Gas Town）"]
    b12["重大度で段を踏む問い（Gas Town）"]
  end
  subgraph 自作["自作（arsenal の工夫）"]
    direction TB
    c1["値をファイルに置く決まりと、書く小さな script<br/>（値を運ぶのは Archon）"]
    c2["Archon の書き方を pack/ に閉じ込める検査"]
    c3["部品の汚れの検査"]
    c4["関門のコード（gates/）"]
    c5["記録を非公開の置き場へ写す"]
    c6["公開の線の守り"]
    c7["版を上げる手順"]
    c8["works-dispatch とのつなぎ"]
  end
  wd["works-dispatch（外）"]
  wd <-->|"依頼・結果・問い"| c8
  自作 -->|"使う"| 任せる
  借りる -->|"使う"| 任せる

  classDef rely fill:#d1fae5,stroke:#059669,color:#064e3b
  classDef borrow fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
  classDef own fill:#ffedd5,stroke:#ea580c,color:#7c2d12
  classDef outside fill:#e5e7eb,stroke:#6b7280,color:#111827,stroke-dasharray:4 3
  class a1,a2,a3,a4,a5,a6 rely
  class b1,b2,b3,b4,b5,b6,b7,b8,b9,b10,b11,b12 borrow
  class c1,c2,c3,c4,c5,c6,c7,c8 own
  class wd outside
  style 任せる fill:#ecfdf5,stroke:#059669
  style 借りる fill:#eff6ff,stroke:#2563eb
  style 自作 fill:#fff7ed,stroke:#ea580c
```

### 0.1 公開の工場から借りる物

公開の工場は、issue を受けて、振り分け・計画・実装・確かめ・マージまでを Archon の上で回す workflow のパック。arsenal と同じ土台・同じ版（Archon 0.18.0 以上）で動く。手元に取り寄せて README と中身を読んだ（2026-12-06）。

- Archon にできるだけ持たせ、パックは最小にする。工程どうしのつなぎは Archon のバインディングだけが持ち、工程の中の script は事実を読むだけで判断しない。
- 人への問い: 工程は人を待たず、事実・選択肢・推す案つきの問いを残して終わり、答えで次の工程を起こす。
- マージの関門: CI が緑の変更も、既定では毎回「入れるか」を問う。問わずに入れてよい条件（方針の行）は、記録がたまってから足す。
- シャドウ: 新しい判定や workflow は、まず横で走らせて「効かせたらこうした」を記録するだけにし、実際と比べてから効かせる。
- 方針ファイル: 工程ごとの方針（`policy/review.md` など）は、パックの既定より使う側のリポジトリの物が勝つ。
- 答え済みの決めの帳面（`rulings.md`）: 工程が問いを出す前に読み、答え済みの問いは二度問わない。arsenal では帳面を非公開の置き場に置く（4.1）。
- 見つけた別の仕事: 確かめの工程が気づいた無関係な問題を、新しい仕事として積む。積んだ仕事から何を取るかは、まとめて決める工程（drain）が選ぶ。
- 大きい仕事を割る・計画へ戻す: 大きい依頼は自分で割って 1 つずつ回す。確かめで計画が悪いと分かったら、実装でなく計画の工程へ戻す。
- 工程ごとのモデルの推奨: どの工程をどのモデルで回すかを、理由つきの推奨ファイルで持つ。
- 届けた物で測る: 受け付けからマージまでの時間・1 件あたりの問いの数・推す案つきの問いの割合（6）。

借りない物:

- 指示文に値を差し込む作り。公開の工場は、前の工程の結果や依頼の中身を `$INPUTS.answers` などの形で指示文に直に差し込む（手元で数えて、指示の md 26 本が使う）。前の工場で部品が流れ専用に汚れたのと同じ形なので、arsenal では値を JSON のファイルで渡す（1.1）。
- パックにそのまま乗ること。乗るとパックの版も追うことになる。型を写して自分で持つ案を推す（未解決の質問の Q3）。

## 1. 土台

### 1.1 層

下の層は上の層を知らない。上の層は下の層の名前を知ってよい。

```
works-dispatch  （arsenal の外）依頼・結果報告・問い・ボード
つなぎ          adapters/works-dispatch/  依頼を workflow の起動に、結果と問いを works-dispatch に渡す
流れ            pack/  Archon の YAML と script のノード。つなぐことだけを書く
関門            gates/  合否のコード。CI からも同じ物を呼ぶ
部品・観点・型  facets/  checks/  contracts/  流れの名前も値も知らない
Archon          ARCHON_VERSION で固定した版
```

```mermaid
flowchart TB
  wd["works-dispatch（外）"]
  adapter["つなぎ adapters/works-dispatch"]
  flow["流れ pack/"]
  gates["関門 gates/"]
  parts["部品・観点・型<br/>facets/ checks/ contracts/"]
  archon["Archon v0.18.0（固定）"]
  wd -->|"依頼"| adapter
  adapter -->|"workflow を起こす"| archon
  adapter -->|"結果・問いを返す"| wd
  flow -->|"名前で引く"| parts
  flow -->|"合否を聞く"| gates
  flow -->|"つなぎを宣言する"| archon
  parts -.->|"知らない"| flow
  gates -.->|"知らない"| flow

  classDef rely fill:#d1fae5,stroke:#059669,color:#064e3b
  classDef borrow fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
  classDef own fill:#ffedd5,stroke:#ea580c,color:#7c2d12
  classDef outside fill:#e5e7eb,stroke:#6b7280,color:#111827,stroke-dasharray:4 3
  class archon rely
  class flow,parts borrow
  class adapter,gates own
  class wd outside
```

色は 0 のセクションと同じ（緑は任せる・青は借りる・橙は自作・灰は外）。流れは公開の工場の型を、部品は takt の分け方を借りて書く。関門とつなぎは自作する。

決まり（前の工場の教訓から）:

- プロンプトは、組み立ての script（`pack/scripts/assemble.ts`。数十行）が部品から組む。決まった順（役・知識・方針・手順・出力の形）につなぎ、値は最後の「入力」の節にだけ JSON で置く。部品のファイルには値も流れの名前も書かない。takt も同じ形で、値（依頼・前の工程の結果）はエンジンが組み立てるときに決まった節（「User Request」「作業結果」など）へ入れ、部品には書かない（`takt prompt` の出力で確かめた）。
  - 組み立ては自作する。Markdown をつなぐだけの小さな処理で、テンプレートからプロンプトを組む作りは広く使われている。takt を組み立てのためだけに入れると、takt が足す枠の文（git の操作の禁止・判断の決まり・レポートの段など）も付いてきて、Archon の工程と二重になる。
  - AI のノードの指示文で置き換えるのは、組み立てた全文 `$assemble.output.prompt` の 1 つだけにする。部品の中や command の md の中で `$INPUTS.…` や `$node.output` を置き換えない。Archon の `$node.output` の置き換えは、そのほか script のノードと分岐の式の中でだけ使う。
  - 値が大きい（差分の全文など）ときは、「入力」の節に置かず、ファイルに置いて節にはその場所だけを書く（1.1.1 の形）。
  - 値を運ぶ仕組みは Archon の物をそのまま使う（`with:` で script のノードに渡し、`output_format` で形を確かめる）。使わないのは、AI のノードの指示文（command の md）の中で `$INPUTS.…` や `$node.output` を置き換える使い方だけ。Archon の手引き（Build your first workflow）は command の md に `$INPUTS.<name>` を差し込む書き方を勧めているので、arsenal は Archon の勧めとも違う使い方をしていることになる。
  - 2026-12-06 に Archon v0.18.0（linux-arm64 のリリースのバイナリ。SHA-256 を照合）で、捨ててよい手元のリポジトリを使って確かめた（1.1.1 と 1.1.2）。
- 流れはつなぐだけで、判断を書かない。判断は工程の中の AI か、関門のコードがする。
- 合否は関門と CI だけが言う。AI の判定は材料にとどめ、新しい判定はまず記録だけして効かせない（シャドウ）。
- Archon が持つ役（受け付け・工程のつなぎ・人への問いと答え・止まった工程の再開・実行の記録）を、自前のコードで作り直さない。

#### 1.1.1 値をファイルで渡す形の確かめ（2026-12-06）

3 つのノードの workflow を組んで、`archon validate workflows` と 1 回の実行を通した。使った workflow は `docs/design/try-json-handoff/` に置いた。

1. `produce`（script）: 差分と前回の指摘を JSON で出す。`output_format` で形を宣言する。
2. `prepare-review`（script）: `with: { payload: $produce.output }` で受け、環境変数 `INPUTS_PAYLOAD` から読んで `$ARTIFACTS_DIR/review/input.json` に書く。`$produce.output` はフィールドを付けない形なので、`produce` の出力の全体（`change` と `previous_findings` の両方）を指す。Archon はそれを JSON の文字列にして `INPUTS_PAYLOAD` に入れ、script はそれを読み直してそのままファイルに書く。
3. `review`（AI。`command: review`）: 指示文は固定の md で、「`$ARTIFACTS_DIR/review/input.json` を読め」と書くだけ。値は差し込まない。`output_format` で答えの形を決める。

結果:

- 通しで完了した。AI のノードは 4.7 秒、費用は約 0.18 ドル（入力 4.3 万トークンの大半は Claude Code の既定の文脈）。
- 初見の読み手の検査で command の md の書き足りない所（入力のフィールドの意味・答えの返し方）を直した後、直した文でもう一度回して同じ答えを得た（AI のノードは 4.6 秒、費用は約 0.05 ドル。2 回目はキャッシュが効いた）。`docs/design/try-json-handoff/` に置いたのは、この 2 回目の文。
- 実行の記録に、AI が `input.json` を Read で読んだ呼び出しが残った。答えの `first_key` はファイルにしか無い値（`calc.py:add:符号`）で、AI がファイルから読んだことが分かる。
- `produce` の出力の形を壊すと（配列の所に文字列）、`produce` が `output_contract`（出力が `output_format` で宣言した形に合わないときに Archon が付ける失敗の種類）で落ち、後ろの 2 つのノードは飛ばされた。形の崩れた値は AI に渡る前に止まる。
- 指示文に残る置き換えは `$ARTIFACTS_DIR`（実行ごとの置き場のパス）だけ。`$produce.output` のような置き換えは、`produce` というノードを持つ流れの中でしか意味を持たないので、それを書いた指示文はその流れ専用になり、ほかの workflow で使い回せない（前の工場が汚れたのはこの形）。`$ARTIFACTS_DIR` はどの workflow のどの実行にも Archon が用意する置き場の名前で、特定のノードの名前も値も含まない。だから指示文はどの流れからでも同じ文のまま使え、部品を流れ専用にしない。

分かった制約:

- AI のノードの `command:` は md のファイル 1 本を引く。部品を 5 種のファイルに分けたとき、1 つのノードで複数の部品をどう合わせて渡すかが残った。1.1.2 で、組み立ての script で解いた。

#### 1.1.2 部品を組み立てる形の確かめ（2026-12-06）

使った workflow と部品は `docs/design/try-assembled/` に置いた。

1. `produce`（script）: 1.1.1 と同じ値を出す。
2. `assemble`（script。`with: { step: review, payload: $produce.output }`）: `steps/review.json`（どの工程がどの部品を使うかのデータ）を読み、`facets/` の 5 種の部品を決まった順につなぎ、最後に「入力」の節として値の JSON を置いて、`{ prompt }` を出す。
3. `review`（AI）: `prompt: $assemble.output.prompt`。`output_format` で指摘の配列の形を決める。

結果:

- 検査と 1 回の実行が通った。AI のノードは 4.4 秒、費用は約 0.17 ドル。
- 答えは、前回の指摘（入力の節の値）と、知識の部品（試験が壊れた実装で赤になるか）に沿った指摘「試験が無い」の 2 件だった。部品と値の両方が AI に届いた。
- AI はファイルを読む呼び出しをしなかった（値は全文の中にある）。
- 部品のファイル 5 本には、値もノードの名前も無い。

残る心配: Archon は 32,768 文字を超えるノードの出力をファイルに逃がし、`$(cat '<パス>')` の形に置き換える。組み立てた全文がこれを超えたとき、AI のノードに全文が渡るかは確かめていない（要確認に足した）。

### 1.2 Archon v0.18.0 の固定のしかた

- `ARCHON_VERSION` の 1 ファイルに、タグ `v0.18.0` と commit `92f03ef6db1817fd582d862fd78bbd1dafaacc3d`（2026-12-06 に `git ls-remote` で確かめた）、使うリリースの成果物ごとの SHA-256 を書く。
- 入れるときは、リリースの成果物（CLI と Claude のプロバイダ）を版を名指して取り、SHA-256 を照合してから置く。`curl | bash` の導入と、Docker の `:latest` は使わない（版が動くため）。
- Archon の家（`ARCHON_HOME`。Archon が実行の状態を置く場所）は arsenal 専用に 1 つ持ち、他の用途と分け合わない。仕事のアイテムと問いが実行をまたいで残る必要があるため。
- v0.18.0 は、終わった実行の成果物とログを既定で 14 日後に消す（Breaking に書かれた変更。未回答の問いや待ちのある実行は消さない）。貯めたい記録は Archon の家に頼らず、各 workflow の最後の script のノードで非公開の記録の置き場へ写す（4.3）。保持の日数は設定に明示して、既定が変わっても気づけるようにする。

### 1.3 takt を併せて使うか

決め（技術の選び方なので、層を増やさない業界の定石で決めた）: 最初は実行の土台に takt を使わない。部品の分け方だけを借りる。

- 訳 1: 実行の土台を 2 つ持つと、互換の破れを受ける面が 2 倍になる。takt も Archon も v1 より前で、互換を壊す変更の頻度はどちらも高い（持ち主の手元の調べ）。
- 訳 2: takt と Archon の差は、思われたより小さい。takt も構造化した出力と、コマンドの終了コードで通す関門を持つ（同じ調べ）。片方で足りる。
- 訳 3: 部品を takt の 5 種で分けておけば、後で takt に載せたくなったときも部品は使い回せる。takt の部品のファイル形式とそのまま互換になるかは 要確認（確かめ方: takt の `docs/workflows.ja.md` の部品の項と、1 つの部品を takt の workflow から引いて回す）。
- 見直す条件: Archon の流れでは重すぎる仕事（1 つのリポジトリの中で書いてレビューして直すだけの短い繰り返し）が 3 本以上たまったとき、または Archon が長く止まったとき。そのときは流れの層（`pack/`）だけを takt の workflow に書き換える。

### 1.4 Archon が版で互換を壊したときの受け方

Archon は v1 より前で、互換を約束しない（メンテナーの裁定「Before v1, a breaking change that needs a manual step from users is acceptable.」coleam00/Archon の issue 4438）。リリースは 2026-11-27 から 12-02 の 6 日で 5 版出ている。受け方は次のとおり。

1. 版を固定し、dev ブランチを追わない。上げるのは、要る機能か安全の直しが出たときと、月に 1 度の見直しのときだけにする。
2. 上げるのは専用の PR 1 本でする。その PR では Archon の版のほかに何も変えない（変更は 1 度に 1 つ）。
3. 上げる PR の中身: リリースノートの Breaking・Changed の節を読んで当たる所を書き出す → `pack/` を直す → CI で `archon validate workflows` と、`evals/cases/` の事例の再生と、1 本の workflow の通しの走らせ（スモーク）を通す → `docs/archon-upgrades.md` に、版・当たった変更・直した所・かかった手間を 1 行ずつ残す。
4. Archon の書き方に依る範囲を `pack/` に閉じ込め、CI で守る。`pack/` の外のファイルに Archon の鍵（`returns:`・`depends_on:`・`$` で始まる置き換えなど）が出たら CI で落とす。`pack/` の中のファイルの数を毎回数えて記録し、増え方を見る（互換の破れ 1 回あたりに直すファイルの上限の目安になる）。
5. 逃げ道: 部品・観点・型・関門は Archon を知らないので、Archon をやめるときも書き直すのは `pack/` とつなぎだけになる。

### 1.5 Archon の機能の洗い出しと、それで変えた所（2026-12-06）

Archon v0.18.0 の文書（`packages/docs-web/src/content/docs/` の書く側と動かす側）を全部読み、「Archon に既に在るので自作しない物」と「Archon に無いので自作のまま残す物」を分けた。主な CLI の引数は、手元のバイナリの `--help` でも確かめた。

Archon に無いので、自作のまま残す物:

- 部品から指示文を組み立てる仕組み。command の md には、別のファイルを取り込む仕組みも、引き継ぐ仕組みも無い（`guides/authoring-commands.md`）。Archon の置き換えは `$` の参照を 1 回だけ値にすることだけ。だから 1.1 の組み立ての script は残す。
- 部品を command の md として直に使わない訳: md の本文の `$` はコードの囲みの中でも参照として扱われ、指す先が無ければ読み込みで落ち、`$ARGUMENTS` などは黙って置き換わる（`reference/variables.md`）。組み立てた全文を `prompt:` で 1 回渡す形なら、部品の中の `$` は文字のまま AI に届く。
- 足せる見込み（作るときに試す）: 役と方針を `systemPrompt:` に分けて渡す。知識を `skills:` で読ませる形は、効いたかを毎回同じ結果で確かめられないので使わない。

Archon に在るので、自作をやめて任せる物:

- 起こす・問う・答える・結果を読む口: `workflow run --item <鍵> --detach --json`・`workflow attention --watch --protocol --json`・`workflow answer --occurrence <id> --as <名乗り> --json`・`workflow result --json`。つなぎ（2.2）は、これを呼ぶだけの薄い物にする。
- 答えた後の再開: `workflow wake --watch`（または `archon serve`）を常に動かしておく。
- 工程の連鎖と人の答え待ち: バインディング（`on.runEnded`・`on.asksSettled`・同じ工程の回数の上限 `binding.limit`）。
- 返事の要らない知らせ: `workflow notice`。works-dispatch へは、つなぎが `attention --notices --json` を読んで写す。
- 依頼ごとの記録: アイテムの裁定・終了・関係・PR の URL（`workflow rule`・`end`・`link`・`change`）。
- 測り: `archon metrics`（ノードが返す数・モデルごとの比べ）と、問いのラベルの数え上げ（推す案が採られた回数 `followed` を含む）。6 の測りはこれで取る。
- シャドウ: 工程に数えない実行の印 `observes: true` を使う（Archon の文書が使い道に shadow judgment を挙げている）。本番の判定との比べ方は、作るときに `archon metrics` の分け方で決める（`--compare` は時刻の前後で比べる物で、シャドウ専用ではない）。
- PR のマージ: `forge pr.merge` は、承認した head の commit に固定してマージし、マージをアイテムに記録する。チェックの決着待ちは `checks.settled`。5.2 の検証つきマージは、GitHub の ruleset とこれを合わせて作る。
- パックの版の固定: `archon plugin add <owner/repo>@<tag>` で、パックを 1 つの commit ごと入れる。受け付けた時点で workflow の中身と設定が凍結される。

ロックインの線: Archon の役（実行・問い・再開・記録・測り・マージ）には寄せきる。前の工場の苦しさは、Archon に寄せたことではなく、(1) 開発中の版を追ったこと、(2) Archon の書き方が指示文の中にまで広がったこと、(3) Archon に無い所を自作で埋め続けたこと、から来た。(1) は 1.2 と 1.4 で、(2) は 1.1 の決まりと CI で、(3) はこの節の「任せる物」で防ぐ。部品・観点・型・関門は Archon の書き方を知らない形のまま貯める。

## 2. works-dispatch との線引き

タスク管理（依頼・結果報告・持ち主への問い・ボード）は works-dispatch が持つ（持ち主の決め、2026-12-06）。works-dispatch の芯（依頼・結果・問いを追記で残す台帳と、その読み書き）は、今ちょうど HTTP の JSON の口に開く設計が並行で進んでいる。arsenal はその口が固まる前に作り始めるので、つなぎを薄く 1 か所に置く。

### 2.1 持ち物の分け方

| 物 | 持ち主 |
|---|---|
| 依頼の受け付けと台帳 | works-dispatch |
| 依頼の状態のボード | works-dispatch |
| 持ち主への知らせ（電話への通知など） | works-dispatch |
| workflow の定義と実行 | arsenal（Archon） |
| 持ち主への問いと答え（正本） | works-dispatch の芯 |
| 実行を止めて答えを待つ印 | arsenal（Archon） |
| 依頼を取る印（期限つき） | works-dispatch の芯 |
| 部品・観点・関門・記録 | arsenal |

### 2.2 流れ

```mermaid
sequenceDiagram
  box rgb(229,231,235) 外
    participant O as 持ち主
    participant W as works-dispatch
  end
  box rgb(255,237,213) 自作
    participant A as arsenal のつなぎ
  end
  box rgb(209,250,229) 任せる
    participant R as Archon
  end
  O->>W: 依頼（workflow の名前と入力）
  W->>A: 依頼の id・workflow の名前・入力の JSON
  A->>R: workflow を起こす（アイテムの鍵 = 依頼の id）
  R-->>A: 問い（選択肢・推す案・重大度）
  A->>W: 問いを台帳に載せる（Archon の問いの id を添える）
  W->>O: ボードと通知
  O->>W: 答え
  W->>A: 答え
  A->>R: 答えを渡して次の工程を起こす
  R-->>A: 終わり（returns の結果）
  A->>W: 結果報告（要約・成果物の場所・PR）
```

- 依頼を受ける: works-dispatch の依頼 1 件を Archon のアイテム 1 件にする。アイテムの鍵は works-dispatch の依頼の id にし、両方の記録を突き合わせられるようにする。起こすのは `archon workflow run <workflow> --item <依頼の id> --input … --detach --json` で、実行の id が返る（v0.18.0 の `--help` で確かめた。`--detach` を付けないと人向けの文字が混ざり、機械で読めない）。
- 問い: 持ち主への問いの正本は works-dispatch の芯に置き、Archon の問いの id（`ref`）を芯の問いに結ぶ。Archon の問いは、実行を止めて答えを待つための印として使う。決め手は、同じ問いに電話のアプリ（Memoria）や Muse からも答えられるようにするには、答えの口を芯の 1 か所にまとめる必要があること（works-dispatch のタスクの API の設計 <https://github.com/raiki61/claude-plugins/blob/main/works-dispatch/docs/specs/2026-12-06-task-api-and-phone-notify-design.md> の 3。司令塔の見立てと同じ。技術の選び方なので、正本を 1 つにする業界の定石で決めた）。
  - つなぎは `archon workflow attention --watch --protocol --json --all` を流し続け、まだ芯に無い問いを芯に載せる（途中で切れても、cursor から読み直せる）。
  - 答えは芯で閉じる（`--settle` か API の `POST /api/v1/questions/<問いの番号>/settle`）。つなぎは芯で閉じた問いを見て、`archon workflow answer --occurrence <id> --as works-dispatch --json` で Archon に渡す。`--occurrence` で 1 回の停止に固定するので、2 度渡しても後のほうは断られる。
  - Archon の側の答えの口（Web の画面・Slack・CLI で人が直に答える）は使わない。答えが 2 か所から入ると、正本が割れるため。
  - 食い違い（works-dispatch に頼む所）: 今の芯の持ち主の問いは、結果報告の頭書きの `[[open]]` からだけ生まれる。実行の途中で、タスクを閉じずに問いだけを載せる口が要る。それが入るまでは、つなぎは途中の問いを `--deliver` の `[[open]]` で返し、答えの後の続きは `--again` で返す。
- 重大度: 問いには、芯の `[[open]]` の `severity`（`P0` 止まっていて答えまで進めない・`P1` 今日中・`P2` それ以外）を付けて載せる。どの重大度を電話に通知するかは works-dispatch が決める（同じ設計の 4 と 6）。
- 依頼を取る: つなぎは workflow を起こす前に、芯の取る操作（`--claim <依頼の id> --claimant arsenal` か API の `POST /api/v1/tasks/<番号>/claim`。期限つきで 1 者だけ）で依頼を取る。取れなければ起こさない。Archon の実行が終わるまで（人の答えを待って止まっている間も）、つなぎが `--heartbeat` で期限を延ばし、結果を返したら `--release` で外す。Archon の「1 つのアイテムで同じ workflow の実行は 1 本」の決まりは arsenal の中の重なりだけを防ぐので、ほかの取り手（Memoria・Muse・サーバー）との取り合いは芯の取る操作で防ぐ。
- 結果を返す: 各 workflow の最後の script のノードが、固定の形（`contracts/result.schema.json`）の結果を書く。つなぎは `archon workflow result <実行の id> --json` で読み、works-dispatch の結果報告にする。
- 依存の向き: arsenal のつなぎは works-dispatch の口を知る。works-dispatch は arsenal の中身を知らず、「workflow の名前と入力の JSON を渡すと、結果と問いが返る」ことだけを知る。
- works-dispatch の芯の口が固まるまでは、つなぎは今の works-dispatch の CLI（依頼・結果報告の命令）を呼ぶ。口が固まったら、つなぎの中だけを書き換える。

## 3. 最初に workflow にする仕事

価値で選ぶ所なので、推す案と別案を並べ、決めは「未解決の質問」の Q1 で持ち主に問う。

### 3.1 推す案: (a) 深いレビュー と (b) arsenal 自身の小さな直し

(a) 自分の番の PR の深いレビュー（今の `/attention:my-turn-deep` を移す）

- 持ち主が移すと言った（「これのメンテも終わります。今日作る新しい工場に移譲する」）。
- 効き目を測る物差しが既に在る。作り直した版の 42 回を数えた測り（<https://github.com/raiki61/claude-plugins/blob/main/attention/docs/measures/my-turn-deep-misses-after-redesign.md>）は、見落とし 221 件のうち、観点が無かった物が 40%、掘る問いの数の上限（80）で掘らなかった物が 14%、掘ったのに指摘の台帳に入らなかった物が 21% だったと書く。移した後に同じ数え方で比べられる。
- 出力は下書きまでで、投稿は持ち主がする。外へ出る物が無く、失敗しても壊れる物が無い。
- 観点（checks/）が最も多く貯まる仕事で、アセットを貯める場所としての arsenal の芯になる。
- 気を付けること: 今の実装は Claude Code の Workflow（段ごとにエージェントを立てる JS の台本、段 0〜16）で、Archon の YAML へは写さず、工程を引き直して組む。レビューする PR は持ち主の他のリポジトリにあり、その中身と実行の記録は公開のこのリポジトリに置かない（4.2）。

(b) arsenal 自身の小さな直し（issue を受けて PR を出すまで）

- arsenal 自身を対象にするので、対象のリポジトリが公開で、記録を公開に置いても困らない。
- 検証つきマージ（5.2）と、Archon v0.18.0 の `checks.settled`（PR のチェックが決着するまで待つ仕組み）を、最初から通しで使う仕事になる。
- Archon の作り手の公開の工場（dynamous-community/archon-software-factory。パック 0.18.0 は Archon v0.18.0 を要する）を手本に読める。手本のパックにそのまま乗るか、型を写すかは、この仕事を組むときに決める（Q3）。

順は (a) を先にする。(a) は外に出る物が無く、観点を貯める仕組みと記録の置き方を先に固められる。

### 3.2 別案

- 別案 1: (b) を先にする。手本のパックが在るので、最初の 1 本が早く回る。代わりに、移すと決めた (a) の保守が新しい工場の外に残る時間が延びる。
- 別案 2: 調べもの（問いを受け、一次の原典を集めて写し、要約のノートにする）を入れる。持ち主が日々いちばん多く回している仕事だが、出力が持ち主の非公開のノートに入るので、公開の場所に置ける部品の比率が低く、記録の線引き（4.2）を先に固める必要がある。3 本目の候補にする。
- 別案 3: 文書の初見の読みの検査（書いた文書を、文脈を持たない読み手に読ませて詰まった所を集める）。小さく、部品として他の workflow からも使えるが、単独での値打ちは小さい。

## 4. アセットの貯め方と置き場

### 4.1 種類と置き場

| アセット | 置き場 | 公開 |
|---|---|---|
| 部品（5 種） | `facets/` | する |
| 観点 | `checks/<観点>/SKILL.md` | する |
| 出力の型 | `contracts/*.schema.json` | する |
| 関門のコード | `gates/` | する |
| 流れ | `pack/` | する |
| 作り物の試験の事例 | `evals/cases/` | する |
| 目標の物差し | `targets.md` | する |
| 実行の記録 | 非公開の置き場 `records/` | しない |
| 実際の PR から作った事例 | 非公開の置き場 `evals/` | しない |
| 答え済みの決め | 非公開の置き場 `rulings.md` | しない |
| 判定を覆した記録 | 非公開の置き場 `overrules/` | しない |
| 対象のリポジトリごとの方針 | 非公開の置き場 `policy/` | しない |

公開のリポジトリの並び:

```
arsenal/
├── ARCHON_VERSION              固定する Archon の版と成果物の SHA-256
├── pack/                       Archon に依る物はここだけ
│   ├── <workflow>/<workflow>.yaml
│   ├── <workflow>/scripts/     その workflow だけが使う script
│   └── scripts/                2 つ以上の workflow が使う script
├── facets/
│   ├── personas/  policies/  knowledge/  instructions/  output-contracts/
├── checks/<観点>/SKILL.md
├── contracts/
├── gates/                      合否のコードと、その試験
├── adapters/works-dispatch/
├── evals/cases/                作り物の事例だけ
├── targets.md
└── docs/
    ├── design/
    ├── decisions.md
    └── archon-upgrades.md
```

- 部品・観点には、流れの名前・工程の名前・値の差し込み口（`{` など）・合否の語を書かない。CI で検査する。
- 観点はスキルの形（SKILL.md）のまま置き、流れの側が「知識」の部品として名指す。中身を 5 種に割り直さない。
- 非公開の置き場は環境変数 `ARSENAL_PRIVATE_DIR` で指し、workflow の script はそこへ書く。公開のリポジトリの中には書かない。非公開の置き場をどこにするかは Q2 で問う。

### 4.2 公開に置いてよい物・置かない物の線

置いてよい物は、誰の仕事にもそのまま使える一般の物だけ。

- 置かない物:
  - 持ち主の個人の情報（名前・連絡先・手元のパスの中のユーザー名・使っている機器やアカウントの細部）
  - 会社の名前・会社のリポジトリの名前・社内の資料と、そこから写した文
  - 公開されていないリポジトリを対象に回した実行の記録・指摘・下書き・その PR から作った試験の事例
  - トークン・鍵・資格情報
- 守り方（技術の選び方なので、公開リポジトリの秘密の漏れを防ぐ業界の定石で決めた）:
  1. 書く場所で分ける: 実行の記録と実例の事例は、workflow が最初から非公開の置き場に書く。公開のリポジトリへは書く口を作らない。
  2. 機械で止める: CI で gitleaks（秘密の文字列の検出）を回す。さらに、出してはいけない語の一覧（会社の名前など。一覧そのものが秘密なので非公開の置き場に置く）を、手元の pre-commit フックと、PR を出す workflow の最後の script で照らす。
  3. 一般化は人を通す: 非公開の記録から公開の部品を作るとき（例: ある見落としから新しい観点を足す）は、中身を一般の言葉に書き直した PR にし、持ち主が通す。
- 公開の事例（`evals/cases/`）は、作り物か、公開のリポジトリの公開の PR から作った物だけにする。

### 4.3 使い回しの輪

```mermaid
flowchart LR
  run["実行"] --> rec["記録（非公開）<br/>結果・指摘・問いと答え"]
  rec --> miss["見落とし・覆した判定"]
  miss --> pr["部品・観点・関門を直す PR（公開・一般化して）"]
  pr --> eval["事例を足す<br/>（作り物は公開・実例は非公開）"]
  eval --> run

  classDef rely fill:#d1fae5,stroke:#059669,color:#064e3b
  classDef borrow fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
  classDef own fill:#ffedd5,stroke:#ea580c,color:#7c2d12
  class run rely
  class miss,eval borrow
  class rec,pr own
```

色は 0 のセクションと同じ。実行は Archon に任せる。覆した判定を残して直す材料にする作りと、事例を足して再生する作りは、公開の工場から借りる。記録を非公開の置き場へ写すことと、非公開の記録を一般化して公開の PR にすることは自作する。

- 各 workflow の最後の script のノードが、結果・指摘・問いと答え・かかった時間と費用を、非公開の `records/` に写す。Archon の保持（14 日で消す）に記録を預けない。
- 持ち主が判定を覆したとき（下書きを捨てた・指摘を誤りとした）は、訳と一緒に `overrules/` に残し、部品を直す材料にする。
- 部品を直したら、直した理由になった事例を `evals/` に足し、次に同じ所で落ちないかを CI か手元で再生する。
- 測りは、直す AI が書き換えられない場所（非公開の置き場と CI）に置く。1 回の点の上下で判断しない。

## 5. CI と、検証してから main に入れる作り

### 5.1 CI

技術の選び方なので、GitHub の安全の手引き（action の SHA 固定・最小の権限）に沿って決めた。

- ランナーは GitHub Actions の標準のランナー（`ubuntu-latest`）。公開リポジトリなので無料で使える。
- action は全部 40 桁の commit SHA で固定し、行末に版をコメントで書く。SHA の更新は Dependabot（`github-actions` の更新）に PR を出させる。固定していない `uses:` は CI で落とす（zizmor などの検査を使う）。
- 権限はワークフローの既定を空（`permissions: {}`）にし、ジョブごとに要る物だけ足す。`pull_request_target` は使わない。
- CI では AI を呼ばず、秘密（API キー）を置かない。AI を回す試験（事例の再生のうち AI を含む物）は、手元で Archon から回す。公開リポジトリの CI に秘密を置くと漏れの面が増え、費用も読めないため。
- ジョブ:
  1. 部品の検査（部品・観点に流れの名前・差し込み口・合否の語が無いか）
  2. 型の検査（`contracts/` の JSON Schema が正しいか、事例の入出力が型に合うか）
  3. 関門の試験（`gates/` の単体の試験。何もしない実装が落ちるか、植えたバグを止めるかの試験を含む）
  4. Archon の検査（`ARCHON_VERSION` の版を SHA-256 を照合して入れ、`archon validate workflows` を通す。`pack/` の外に Archon の鍵が無いかを数える）
  5. 公開の安全の検査（gitleaks）
  6. action の固定の検査

### 5.2 検証してから main に入れる

Gas Town の Refinery は Bors 方式のマージキューで、エージェントは main に直に push せず、入れる前の形で試験を通し、赤なら原因の変更を切り分ける（持ち主の手元の調べ）。この考え方を借りる。

- GitHub のマージキューは、組織の持ち物の公開リポジトリと、Enterprise Cloud の組織の非公開リポジトリでしか使えない（GitHub の文書）。arsenal は個人の持ち物なので使えない。
- そこで、main の保護の規則（ruleset）で同じ考え方を作る:
  1. main へは PR からだけ入れる。直の push と force push を禁じる。エージェントは main に push しない。
  2. 5.1 の CI を必須のチェックにする。
  3. 「マージの前に、ブランチを最新の main に追いつかせる」を必須にする。これで、入れる直前の main と合わせた形で CI が通った物だけが入る。キューが 1 本ずつ試すのと同じ効き目になる。PR の数が少ない間は、これで足りる。
- workflow が PR を出す仕事（3.1 の (b)）は、Archon の `checks.settled` で PR のチェックが決着するまで待ち、緑なら持ち主への問い（「入れるか」）を残す。最初は毎回問い、問わずに入れてよい条件（方針の行）は、記録がたまってから足す。
- 同時に走る PR が増えて、追いつかせ直しの待ちが目立ったら、リポジトリを組織の持ち物に移してマージキューを使う案を出す（そのときに持ち主に問う）。

## 6. 測り

公開の工場の物差しを借りて `targets.md` に置く。数は Archon の `archon metrics` と問いのラベルの数え上げで取り、自作の集計は作らない（1.5）。

- 依頼から結果報告までの時間
- 結果報告 1 件あたりの問いの数
- 推す案つきの問いの割合
- 持ち主が判定を覆した数
- Archon の版を上げる 1 回あたりの、直したファイルの数と手間
- (a) の深いレビューでは、上の測りの文書と同じ数え方の、1 回あたりの見落とし

## 7. 作る順（設計が入った後の別のタスク）

1. 骨組み: `ARCHON_VERSION`・並び・CI（5.1 の 1〜6）・main の保護の規則。
2. 結果の型とつなぎ: `contracts/result.schema.json`、非公開の記録へ写す script、works-dispatch のつなぎ（今の CLI を呼ぶ形）。
3. 最初の workflow（Q1 で決まった物）。
4. 2 本目の workflow。
5. 最初の Archon の版の見直し（1.4 の手順を 1 度通す）。

## 未解決の質問

持ち主に決めてほしいこと。推す案の訳は本文の節に書いた。

- Q1（価値で選ぶ）: 最初に workflow にする仕事。推す案は (a) 深いレビューを先、(b) arsenal 自身の小さな直しを次（3.1）。別案は (b) を先にする・調べものを入れる・文書の初見の読みの検査（3.2）。
- Q2（価値で選ぶ）: 非公開の置き場をどこにするか。推す案は、新しい非公開のリポジトリを 1 つ作る（arsenal と同じ並びで `records/`・`evals/`・`rulings.md`・`overrules/`・`policy/` を持つ）。訳: 公開の arsenal と同じ版の管理と PR の流れで記録を扱え、持ち主のノートの置き場と混ざらない。別案は、持ち主の既存の非公開のノートのリポジトリの下に置く（作る物が減るが、ノートと実行の記録が混ざる）。
- Q3（価値で選ぶ。(b) を組むときでよい）: Archon の作り手の公開の工場のパックに乗るか、型を写して自分で持つか。推す案は、型を写して自分で持つ。訳: 公開の工場は指示文に値を差し込む作り（`$INPUTS`）を使っており、1.1 の決まりと逆になる。別案は、そのまま乗る（流れを書く手間が減るが、パックの版も追うことになる）。

## 要確認

- takt の部品のファイル形式と、ここの 5 種の分け方が、そのまま互換になるか（1.3）。
- 組み立てた全文が 32,768 文字を超えたとき、`prompt: $assemble.output.prompt` で AI のノードに全文が渡るか（1.1.2）。確かめ方: 大きな知識の部品を足して 1.1.2 の workflow を回し、AI の答えが部品の末尾の中身に触れるかを見る。超えるなら、全文をファイルに書いて command の md から読ませる形に替える。
- （済み。1.1.2）1 つの AI のノードに、5 種の部品を合わせて渡す形。組み立ての script で組んで渡せた。
- （済み。1.5・2.2）works-dispatch の依頼の id を鍵にして workflow を起こす CLI の形と、問いを機械で読む形。v0.18.0 の `--help` で引数が在ることを確かめた。実際に問いを出して `--protocol` の出力を読むのは、つなぎを作るタスクで確かめる。
- GitHub のマージキューの対象の条件が今も変わっていないか（5.2）。確かめ方: GitHub の文書「Merging a pull request with a merge queue」の対象の欄。

## 決めの記録

この文書の中で、持ち主に問わずに決めた所と、その決まり:

- takt を実行の土台に使わない（1.3）: 層を増やさない定石。見直す条件を書いた。
- 問いの正本を Archon に置く（2.2）: 状態の正本を 1 か所に置く定石。
- 公開の線の守り方（4.2）と CI の作り（5.1）: GitHub の安全の手引き（action の SHA 固定・最小の権限・`pull_request_target` を避ける）と、秘密の検出の定石。
- 検証つきマージを ruleset で作る（5.2）: マージキューが使えないので、同じ効き目の標準の設定で作った。

## 参考

- Archon v0.18.0 のリリースノート: <https://github.com/coleam00/Archon/releases/tag/v0.18.0>
- Archon の issue 4438（v1 より前の互換の方針）: <https://github.com/coleam00/Archon/issues/4438>
- 前の工場の構想（アーカイブ・読むだけ）: <https://github.com/raiki61/works-factory/blob/design/next-factory/docs/plans/2026-11-16-dynamic-hybrid.md> の 13 のセクション
- 深いレビューの測り: <https://github.com/raiki61/claude-plugins/blob/main/attention/docs/measures/my-turn-deep-misses-after-redesign.md>
- GitHub のマージキュー: <https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/merging-a-pull-request-with-a-merge-queue>
- Gas Town（Refinery のマージキュー・`gt escalate`）: <https://github.com/gastownhall/gastown>
- Archon の作り手の公開の工場: <https://github.com/dynamous-community/archon-software-factory>
