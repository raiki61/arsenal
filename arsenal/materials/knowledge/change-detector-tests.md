# 実装を写したテスト

テスト対象のコードと同じ情報を形を変えて写しただけのテストを、変更検知テスト（change-detector test）と呼ぶ。例は、対象が呼ぶ部品をすべてモックにして、呼ばれた順だけを確かめるテストである。こうしたテストは、振る舞いを変えない変更にも落ち、変更の前後どちらのコードの正しさも確かめない。欠陥を見つけずに保守の費用だけを足すので、価値は負であり、書き直すか消す。呼ばれ方の確認（相互作用のテスト）を使いすぎたテストも、同じ理由で変更検知テストになる。公開の API を通して振る舞いを確かめるテストは、実装を変えるたびに直さずに済む。

<!-- 出所: Testing on the Toilet: Change-Detector Tests Considered Harmful（<https://testing.googleblog.com/2015/01/testing-on-toilet-change-detector-tests.html>）、Software Engineering at Google の 13 章 Test Doubles（<https://abseil.io/resources/swe-book/html/ch13.html>）、Testing on the Toilet: Test Behavior, Not Implementation（<https://testing.googleblog.com/2013/08/testing-on-toilet-test-behavior-not.html>） -->
