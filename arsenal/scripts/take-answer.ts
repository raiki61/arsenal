// 書かれていなかった前提への人の答え（INPUTS_ANSWER。問いを出さなかったときは、ワークフローの if_skipped で空）と、選んだ答え方（INPUTS_DECISION）を、後ろの段に渡す 1 つの値にする。
// 問いを出したときだけ答えがあり、出さなかったときの空を、後ろの AI の段のプロンプトでは区別できないので、ここで字にする。
// 返す物: answer（答えの文。問いを出さなかったときは none、分からないまま進めると選んだときは unknown を頭に付けた文）。
const decision = process.env.INPUTS_DECISION ?? "";
const written = (process.env.INPUTS_ANSWER ?? "").trim();
const answer =
  decision === ""
    ? "none: no assumption was asked about"
    : decision === "unknown"
      ? `unknown: the person chose to go on without answering. ${written}`.trim()
      : written || "(the person chose to answer but wrote nothing)";
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ answer }));
