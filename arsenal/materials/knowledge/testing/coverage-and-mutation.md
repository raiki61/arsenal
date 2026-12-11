# カバレッジとテストの強さ

カバレッジはテストが実行したコードを数え、実行した結果を確かめたかは数えない。Google は、高いカバレッジはテストの質を保証せず、100% に近づけることに集中すると、誤った安心と、保守の要る価値の低いテストを生むと書く。逆に、低いカバレッジは、広い範囲がまったく自動で試されていないことを示す。Google の目安は 60% を許容、75% を称賛、90% を模範とするが、上から一律に決めず、各チームが選ぶ。テストが実行した行を確かめているかを測るには、コードを少し変えた変異体をテストが落とすかを見る変異テストのほうが良い。Google の調べでは、約 70% の場合で、バグが変異体と結び付いていた。

<!-- 出所: Software Engineering at Google の 11 章 Testing Overview（<https://abseil.io/resources/swe-book/html/ch11.html>）、Code Coverage Best Practices（<https://testing.googleblog.com/2020/08/code-coverage-best-practices.html>）、Mutation Testing（<https://testing.googleblog.com/2021/04/mutation-testing.html>） -->
