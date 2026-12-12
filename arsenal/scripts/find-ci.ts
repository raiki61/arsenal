// 差分が CI の定義を触ったかを返す（touched。触った定義のパスは paths）。受け取るのは、差分のファイルのパス（INPUTS_DIFF_PATH。unified diff）。
// CI の定義かは、パスの字だけで決まるので、AI に決めさせずに字で決める。並べたのは、名の知れた CI のサービスが定義を読む決まった場所である（各サービスの文書）。
// 並びに無い CI（独自のスクリプトから動かす物など）は拾わない。拾わないことは、受け取る側が扱う。
import { readFileSync } from "node:fs";

const CI = [
  /^\.github\/workflows\/[^/]+\.ya?ml$/, // GitHub Actions のワークフロー
  /^\.github\/actions\//, // GitHub Actions の、リポジトリの中の action
  /^\.gitlab-ci\.ya?ml$/, // GitLab CI/CD
  /^\.circleci\//, // CircleCI
  /(^|\/)Jenkinsfile$/, // Jenkins
  /^azure-pipelines\.ya?ml$/, // Azure Pipelines
  /^bitbucket-pipelines\.yml$/, // Bitbucket Pipelines
  /^\.buildkite\//, // Buildkite
  /^\.travis\.yml$/, // Travis CI
  /^cloudbuild\.ya?ml$/, // Google Cloud Build
];
const file = process.env.INPUTS_DIFF_PATH ?? "";
if (file === "") throw new Error("find-ci: INPUTS_DIFF_PATH is not set. Pass the path of the diff file.");
// 差分の中の、変更の前と後のパスの行（--- a/… と +++ b/…）を読む。名前を替えたファイルは、前と後の両方を見る。/dev/null は、足したか消したファイルの片側である。
const paths = new Set(
  readFileSync(file, "utf8")
    .split("\n")
    .flatMap((line) => /^(?:---|\+\+\+) [ab]\/(.+)$/.exec(line)?.slice(1) ?? [])
    .map((path) => path.replace(/\t$/, "")),
);
const touched = [...paths].filter((path) => CI.some((pattern) => pattern.test(path))).sort();
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ touched: touched.length > 0, paths: touched }));
