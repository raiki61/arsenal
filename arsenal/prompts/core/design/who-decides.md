# 使う側が、相手の決める事を代わりに決めていないか

決めるのは、それを知っている者である。ほかの者は、相手の事情を先に調べて代わりに決めず、頼んで、返った結果で自分の次の手を決める。たとえば、ファイルを開けるかは、開くときに OS が決める。

コードの 1 つずつに、次を問う。

- このコードは、なぜそれを知っているのか。
- 何を渡され、何ができるようにしてあるのか。
- 相手が中を変えたら、ここも直すことになるか。
- 本来は、誰が決める事か。1 つに言えなければ、言えないと書く。決める持ち主になる物が、コードの中にまだ無いことがある。

見分けるのは、相手の状態を聞いたかどうかではなく、聞いた後で誰の仕事を決めたかである。相手の仕事を決めていれば、だめである。

例:

- 調べてから頼む。
  - だめ: `if can_read(path): f = open(path)`。調べた後、開くまでの間に、ほかの者がファイルを変えられる。聞く口が関数になっていても同じである。
  - 良い: そのまま `open(path)` を呼び、断られたら、その時の手を決める。
- 状態の名前から推し量る。
  - だめ: `if pod.phase == "Running": ...` と、状態の名前から、まだ動いている物かを推し量る。持ち主が状態を 1 つ足すたびに、使う側を全部直すことになる。名前を列挙型（Enum）にしても同じである。
  - 良い: 使う側が知りたい条件（もう終わって、動き出さないか、など）に、持ち主が直に答える。
- やり方を代わりに選ぶ。
  - だめ: `if driver.can_clone(image): driver.clone(image)`、できなければ `driver.unpack(image)`。速い作り方をいつ使えるかは、上の層では分からない。
  - 良い: `base = ensure_image(spec)` と用意を頼み、返った物があれば複製し、無ければ展開する。分岐は残るが、相手の事情ではなく、頼んだ結果で選んでいる。

次のときは、使う側が決めてよい。

- 相手には何も頼まず、自分の見せ方だけを決めるとき。持ち主が答えると決めた問いで聞く。
- 決めを引き取る層を間に作っても、よく知られた操作を薄く包むだけのとき。読む者が確かめる層が増え、かえって分かりにくくなる。

<!-- 例の出所（短く作り直した）: 調べてから頼む例は、Python の os.access（<https://docs.python.org/3/library/os.html#os.access>）と Node.js の fs.access（<https://nodejs.org/api/fs.html>）。状態の名前の例は、Kubernetes の API の決まりが phase をやめた訳（<https://github.com/kubernetes/community/blob/master/contributors/devel/sig-architecture/api-conventions.md>、<https://github.com/kubernetes/kubernetes/issues/7856>）。やり方を選ぶ例は、LXD のレビューと最終形（<https://github.com/canonical/lxd/pull/17630#discussion_r2884693817>）。 -->
<!-- 使う側が決めてよいときの出所: Node.js の fs.access（同じ頁）、Android の package visibility（<https://developer.android.com/training/package-visibility/use-cases>）、WPF の CanExecute（<https://learn.microsoft.com/en-us/dotnet/desktop/wpf/advanced/commanding-overview>）、chisel のレビュー（<https://github.com/canonical/chisel/pull/264#discussion_r2768593262>）、Linux カーネルの Abstraction layers（<https://docs.kernel.org/process/4.Coding.html>）。 -->
<!-- 考えの出所: Parnas の On the Criteria To Be Used in Decomposing Systems into Modules（<https://www.win.tue.nl/~wstomv/edu/2ip30/references/criteria_for_modularization.pdf>）。モジュールは、設計の決定を 1 つ知り、それをほかから隠す、という考えだけを借りた。 -->
<!-- 足した訳: 問いを渡さない AI は、使う側が相手の決まりを知っているコードを指摘せず、直し方にも、値の型を替えるだけの案を出した（issue #296）。初めの 3 つの問いは、作り物の例と一緒に渡した試しで、使う側が相手の中身を代わりに書き換える形を減らした。確かめていない事: 例を世の中の実例に替えた後の、今の文では試していない。問題の無い形をだめと言いすぎないかも、測っていない。 -->
