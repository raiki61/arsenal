# テストの大きさと範囲

Google は、テストを、大きさ（走らせるのに使う資源）と範囲（確かめるコードの道筋）という別の 2 つの軸で分ける。小さいテストは 1 つのプロセスの中で、中くらいのテストは 1 台の機械の中で（ネットワークは localhost まで）動き、大きいテストは複数の機械にまたがってよい。単体と結合という範囲の呼び名でなく大きさで分けるのは、テストの集まりに最も求める性質が、範囲によらず、速さと決定性（同じ入力なら毎回同じ結果）だからである。Google の測定では、テストが大きいほど（バイナリの大きさ、メモリの使用量、ビルドするライブラリの数で測って）、同じコードで通ったり落ちたりする flaky なテストになりやすかった。

<!-- 出所: Software Engineering at Google の 11 章 Testing Overview（<https://abseil.io/resources/swe-book/html/ch11.html>）、Where do our flaky tests come from?（<https://testing.googleblog.com/2017/04/where-do-our-flaky-tests-come-from.html>） -->
