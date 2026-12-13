// 変更の仕組みと対象の名前を拾うスクリプト（mark-names.ts）のテスト。使い捨てのリポジトリに、定義と言及を置いて動かす。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

let repo: string;
const env = () => ({ PATH: process.env.PATH ?? "", HOME: repo, GIT_CONFIG_NOSYSTEM: "1" });
beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "mark-names-"));
  Bun.spawnSync(["git", "init", "-q"], { cwd: repo, env: env() });
  mkdirSync(join(repo, "src"));
  writeFileSync(join(repo, "src/retry_queue.ts"), 'export function sendWithRetry() {}\nconst rows = db.query("SELECT * FROM pg_stat_activity");\n// keepAlive_ms is only in a comment\n');
  writeFileSync(join(repo, "README.md"), "Set max_retries to 3.\n");
  Bun.spawnSync(["git", "add", "-A"], { cwd: repo, env: env() });
});
afterEach(() => rmSync(repo, { recursive: true }));
function run(outline: unknown) {
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "mark-names.ts")], { cwd: join(repo, "src"), env: { ...env(), INPUTS_OUTLINE: JSON.stringify(outline) } });
  return { code: child.exitCode, out: child.exitCode === 0 ? JSON.parse(child.stdout.toString()) : null, stderr: child.stderr.toString() };
}
const outline = (mechanisms: { mechanism: string; premise: string }[]) => ({
  purpose: "p",

  means: ["a retryQueue in src/retry_queue.ts, answering HTTP 200 on 4.0.0", "再送キュー方式"],
  mechanisms,
  none_reason: "",
});

test("仕組みに番号を付けて変更の仕組みにし、行の中の識別子のうち、対象が定めた物だけを対象の名前にする", () => {
  const text = "Builds sendWithRetry in retry_queue.ts, reading pg_stat_activity, max_retries and keepAlive_ms.";
  const { out } = run(outline([{ mechanism: text, premise: "Needed because PostgreSQL drops idle connections." }]));
  expect(out.lines).toEqual([{ n: 1, where: "mechanism 1", text: `${text} Premise: Needed because PostgreSQL drops idle connections.` }]);
  // 作業ツリーのフォルダの名は形によらず数え、パスの名とコードの定義の形も数える。コードで使うだけの名前、文書とコメントの中の言及、世の中の製品の名前は数えない。
  expect(out.own_names).toEqual([basename(repo), "retry_queue.ts", "sendWithRetry"].sort());
  // 文字を含まない語（HTTP の番号や版）は、手段の語にしない。
  expect(out.means_words).toEqual([
    { word: "retryQueue", kind: "id" },
    { word: "src/retry_queue.ts", kind: "id" },
    { word: "再送キュー方式", kind: "ja" },
  ]);
});

test("仕組みが 1 つも無ければ、書き出した役の訳を添えて失敗する", () => {
  const r = run({ ...outline([]), none_reason: "Only a version number changes." });
  expect(r.code).not.toBe(0);
  expect(r.stderr).toContain("mark-names: the change has no mechanism to compare (Only a version number changes.)");
});

test("origin の持ち主と名前と、まだ追跡していない新しいファイルのパスも、対象の名前にする", () => {
  Bun.spawnSync(["git", "remote", "add", "origin", "git@example.com:acme/widgets.git"], { cwd: repo, env: env() });
  writeFileSync(join(repo, "src/fresh_cache.ts"), "export {};\n");
  const { out } = run(outline([{ mechanism: "Adds fresh_cache.ts.", premise: "p" }]));
  expect(out.own_names).toEqual([basename(repo), "acme", "fresh_cache.ts", "widgets"].sort());
});
