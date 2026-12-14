// 差分が CI の定義を触ったかを返す（touched と、何を見てそう決めたかの 1 行の reason）。受け取るのは、差分のファイルのパス（INPUTS_DIFF_PATH。前置きが a/ と b/ の、git の unified diff）。
// CI の定義かは、パスの字だけで決まるので、AI に決めさせずに字で決める。並べたのは、名の知れた CI のサービスが定義を読む決まった場所である（各サービスの文書）。
// 並びに無い CI（独自のスクリプトから動かす物など）は拾わない。拾わないことは、reason に書き、受け取る側が扱う。
// 外す条件: 変更を読んで判断の種類を見分ける AI が、CI の定義を触った変更を取りこぼさないと、過去の変更で示せたとき。
import { readFileSync } from "node:fs";
import { changedPaths } from "./change-diff";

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
const paths = changedPaths(readFileSync(file, "utf8"));
const touched = [...paths].filter((path) => CI.some((pattern) => pattern.test(path))).sort();
const reason =
  touched.length > 0
    ? `The change touches CI definitions: ${touched.join(", ")}.`
    : `None of the ${paths.size} changed paths is at a known CI definition location; CI run from other places is not detected.`;
// process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
process.stdout.write(JSON.stringify({ touched: touched.length > 0, reason }));
