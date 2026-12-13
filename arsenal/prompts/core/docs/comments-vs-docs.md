# コードのコメントと文書の分け方

コードのコメントには、コードを読んでも分からない「なぜ」を書く。何をしているかはコードが示すので、言い直さない。クラスやファイルの頭のコメントは、その物の役、受け取る物、返す物を書く所である。API のコメントには、実装の細かい所と、設計の判断を書かない。使う人が知るべきは振る舞いで、実装はインターフェースの後ろに隠れるからである。設計の判断と、いくつものファイルをまたぐ理由と全体像は、設計の文書に書く。1 つのファイルの中で閉じる理由は、そのファイルのコメントに書き、文書には写さない。

<!-- 出所: Software Engineering at Google の 10 章「Documentation」（<https://abseil.io/resources/swe-book/html/ch10.html>）、Google の文書ガイドの Best practices（<https://google.github.io/styleguide/docguide/best_practices.html>） -->
