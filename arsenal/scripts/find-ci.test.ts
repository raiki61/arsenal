// 差分が CI の定義を触ったかを返すスクリプト（find-ci.ts）のテスト。テストはスクリプトの隣に置く（方式設計書の「置き場と依存の向き」）。
// 差分は、一時のリポジトリで実際の git diff から作る（手で組んだ差分は、git の出す形とずれうるため）。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

let dir: string;
const git = (...args: string[]) => Bun.spawnSync(["git", "-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: dir }).stdout.toString();
const put = (path: string, body = "x\n") => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), body);
};
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "find-ci-"));
  git("init", "-q");
  put("src/a.ts");
  put("old/Jenkinsfile");
  put("run.sh");
  git("add", ".");
  git("commit", "-q", "-m", "base");
});
afterEach(() => rmSync(dir, { recursive: true }));

// 作業ツリーの変更を、collect と同じ形の git diff にして渡す
function run(withDiff = true) {
  const env: Record<string, string> = { PATH: process.env.PATH ?? "" };
  if (withDiff) {
    git("add", "-A");
    writeFileSync(join(dir, "change.diff"), `This file is the change.\n\n${git("-c", "core.quotePath=false", "diff", "--no-color", "--src-prefix=a/", "--dst-prefix=b/", "--cached", "-M")}`);
    env.INPUTS_DIFF_PATH = join(dir, "change.diff");
  }
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "find-ci.ts")], { env });
  return { code: child.exitCode, out: child.exitCode === 0 ? JSON.parse(child.stdout.toString()) : null, stderr: child.stderr.toString() };
}

test.each([
  ".github/workflows/check.yml",
  ".github/workflows/check.yaml",
  ".github/actions/setup/action.yml",
  ".gitlab-ci.yml",
  ".circleci/config.yml",
  "Jenkinsfile",
  "azure-pipelines.yml",
  "bitbucket-pipelines.yml",
  ".buildkite/pipeline.yml",
  ".travis.yml",
  "cloudbuild.yaml",
])("CI の定義（%s）を足したら、触ったとして、そのパスを訳に書く", (path) => {
  put(path);
  const { out } = run();
  expect(out.touched).toBe(true);
  expect(out.reason).toContain(path);
});

test("名前だけを替えた CI の定義と、モードだけを変えた CI の定義も、触ったとする", () => {
  mkdirSync(join(dir, "ci"));
  git("mv", "old/Jenkinsfile", "ci/Jenkinsfile");
  expect(run().out.touched).toBe(true);
  git("commit", "-q", "-m", "moved");
  // Windows はファイルに実行の印を持たず、git もモードを作業ツリーから読まない（core.fileMode が false）。索引の印も変え、どの OS でもモードの変更を差分に出す（issue #218）。
  chmodSync(join(dir, "ci/Jenkinsfile"), 0o755);
  git("update-index", "--chmod=+x", "ci/Jenkinsfile");
  expect(run().out.touched).toBe(true);
});

test("CI の定義を触っていなければ、触っていないとして、見た数と拾わない物を訳に書く", () => {
  // .github の下でも CI の定義でない物、ワークフローの下の入れ子、CI から動かすだけのスクリプトは数えない
  put("src/a.ts", "y\n");
  put(".github/dependabot.yml");
  put(".github/workflows/sub/check.yml");
  put("run.sh", "y\n");
  const { out } = run();
  expect(out.touched).toBe(false);
  expect(out.reason).toContain("None of the 4 changed paths");
});

test("差分のファイルを渡されなければ、失敗する", () => {
  const r = run(false);
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("find-ci: INPUTS_DIFF_PATH is not set.");
});
