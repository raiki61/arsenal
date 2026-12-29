# いちばん悪い使い方をされたら、何ができるか

悪用のケース（abuse case）: 作った人が思っていない使い方で、攻撃者が機能や結果を操作するシナリオである。

変更が足すか広げる入口ごとに、シナリオを 1 つ書く。

- 誰がここまで来られるか。その中で、いちばん信用していないのは誰か。
- その人が、わざと最悪の値、回数、順番で使うと、何ができるか。見えないはずの物を読む、変える、ほかの人の分まで止める、費用を使わせる、を順に当てる。
- 権限のある処理を、権限の無い人が代わりに動かせないか（混乱した代理人、confused deputy）。
- 守りを足す変更なら、同じ事がもっと普通の経路からできないか。できるなら、その守りは塞いだことにならない。

シナリオが、もともと同じ事をできる人にしか成り立たないなら、挙げない。

<!-- 出所: OWASP の Abuse Case Cheat Sheet（<https://cheatsheetseries.owasp.org/cheatsheets/Abuse_Case_Cheat_Sheet.html>）、CWE-441 の Confused Deputy（<https://cwe.mitre.org/data/definitions/441.html>）、Linux のレビュー（<https://lore.kernel.org/r/20200606142850.GK23230@ZenIV.linux.org.uk>。ほかの人の分まで止める力）、Linux のレビュー（<https://lore.kernel.org/r/20180605115340.GO30522@ZenIV.linux.org.uk>。もっと普通の経路）。例を載せないのは、集めた指摘の中に、直しが入った物が無かったため。lore.kernel.org のページは自動取得を拒否するので開かず、配られているメールの写しで確かめた。 -->
