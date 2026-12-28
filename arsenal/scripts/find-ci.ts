// 差分（INPUTS_DIFF_PATH。ファイルのパス）が CI の定義を触ったかを返す。
// CI の定義かは、パスの字だけで決まるので、AI に決めさせない。並べたのは、名の知れた CI のサービスが定義を読む決まった場所である（各サービスの文書）。並びに無い CI は拾わないので、それを reason に書き、受け取る側が扱う。
// 外す条件: 変更を読んで判断の種類を見分ける AI が、CI の定義を触った変更を取りこぼさないと、過去の変更で示せたとき。
import { readFileSync } from "node:fs";
import { changedPaths } from "./change-diff";

const CI = [
  /^\.github\/workflows\/[^/]+\.ya?ml$/,
  /^\.github\/actions\//,
  /^\.gitlab-ci\.ya?ml$/,
  /^\.circleci\//,
  /(^|\/)Jenkinsfile$/,
  /^azure-pipelines\.ya?ml$/,
  /^bitbucket-pipelines\.yml$/,
  /^\.buildkite\//,
  /^\.travis\.yml$/,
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
// process.exit を呼ばない（訳は run-file.ts の頭）
process.stdout.write(JSON.stringify({ touched: touched.length > 0, reason }));
