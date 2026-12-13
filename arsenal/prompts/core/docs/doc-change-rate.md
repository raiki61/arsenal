# 変わる速さで、書く所を分ける

文書の正しさは、最後に直した時期と、その文書に関わるコードがどれだけ変わったかで決まる。技術者は、変更の手続きに組み込まれない限り、文書をめったに直さない。構造や設計のような抽象度の高い決めは長く正しく、名前の並び、一覧、数は、物を足すたびに古くなる。そのため、長く変わらない文書には、それより速く変わる物を書かない。一覧が要るときは、物そのものから機械で作るか、物の置き場を指す。「今は」「新しい」「現在」のような時の語は、書いた時が過ぎると誤りになる。今どう動くかだけを書き、時を書くときは日付か版を添える。実装を終えた後の設計の文書は、決めた事とその訳の記録として残し、実装に合わせて一部だけ直した、半分だけ正しい文書にしない。

<!-- 出所: How Software Engineers Use Documentation: The State of the Practice（Lethbridge、Singer、Forward 2003。<https://courses.cs.duke.edu//cps196.1/fall11/classwork/Lethbridge-Singer-Forward-2003.pdf>）、Google の開発者向け文体ガイドの Timeless documentation（<https://developers.google.com/style/timeless-documentation>）、Google の文書ガイドの Best practices（<https://google.github.io/styleguide/docguide/best_practices.html>） -->
