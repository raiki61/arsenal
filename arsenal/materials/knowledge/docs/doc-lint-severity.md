# 文書の lint で、止める規則の数

文書の文を見る lint（Vale、textlint など）は、規則ごとに、CI を止めるか、知らせるだけかを決める。止める規則が多すぎると、書く人は、CI が大事でない訳で落ちると覚え、規則をその場で外したり、検査を無視したりし始める。少なすぎると、誰も読まない報告になる。GitLab は、止める規則の指摘を変更の差分に出して CI を落とし、知らせるだけの規則と分ける。語の表を使う規則は、別の語の一部や、その分野で決まった意味の語に当たって誤って止まりやすいので、入れる前にすでにある文書にかけて、どれだけ当たるかを見る。コードの字（インラインのコードやコードのブロック）は、既定で検査の外に置く道具が多い。

<!-- 出所: Automate style checks with Vale（Fern。<https://buildwithfern.com/post/automate-style-checks-vale>）、Vale documentation tests（GitLab。<https://docs.gitlab.com/development/documentation/testing/vale>）、Scoping（Vale。<https://docs.vale.sh/topics/scopes>）、Linting the Buildkite docs（Buildkite。<https://buildkite.com/blog/linting-the-buildkite-docs>） -->
