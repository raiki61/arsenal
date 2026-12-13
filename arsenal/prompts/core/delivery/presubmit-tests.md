# マージ前に走らせるテスト

Google の目安では、マージの前（presubmit）に走らせるのは、速く信頼できるテストだけである。マージ前で取りこぼした分は、マージの後（post-submit）で見つけることになり、いくらかの切り戻しを受け入れる。マージの後では、扱う仕組みがある限り、長い実行時間と多少の不安定さを受け入れる。Google の TAP では、すべてのテストを確かめる前のコミットを許した結果、変更を出すまでの平均の待ちが約 11 分になった。

<!-- 出所: Software Engineering at Google の 23 章 Continuous Integration（<https://abseil.io/resources/swe-book/html/ch23.html>） -->
