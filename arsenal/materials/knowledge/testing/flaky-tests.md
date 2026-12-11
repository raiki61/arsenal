# 不安定なテストの扱い

同じコードで通ったり落ちたりするテストを、flaky なテストと呼ぶ。Google では、テストの実行の約 1.5% が flaky な結果を返し、テストの約 16% に何らかの不安定さがあり、マージの後に通るから落ちるへ移った例の約 84% に flaky なテストが関わっていた。落ちたら自動で試し直す、3 回続けて落ちたときだけ失敗とする、といった手当ては、誤った失敗を減らすが、開発者が自分のテストの不安定さを無視するのを促す。不安定なテストを重要な経路から外し（隔離）、不具合として登録する手当ては、本物の競合状態などの欠陥を隠しうる。Kubernetes は、テストのジョブに失敗時の自動の試し直しを許さず、見つけた flaky なテストは、直すか、重要な経路から隔離する。

<!-- 出所: Flaky Tests at Google and How We Mitigate Them（<https://testing.googleblog.com/2016/05/flaky-tests-at-google-and-how-we.html>）、Kubernetes の Flaky Tests（<https://github.com/kubernetes/community/blob/master/contributors/devel/sig-testing/flaky-tests.md>） -->
