// 組み立てのコード（assemble.ts）のテスト。テストはコードの隣に置き、展開でコードと一緒に写る（方式設計書の「置き場と依存の向き」）。
// Archon と同じ渡し方（PACK_DIR と INPUTS_<名前> の環境変数）で起動し、標準出力を見る。部品ごとの範囲を返す関数（parts。流れの図が呼ぶ）は、直に呼ぶ。
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parts } from "./assemble";

let pack: string;

// テスト用の小さい部品。Archon の記号に見える字も、そのまま残ることを確かめる。
const MATERIALS: Record<string, string> = {
  "personas/a": "# 役 A\n",
  "policies/b": "方針 B。$INPUTS.input と $run.output と {{x}} は、ただの字である。\n",
  "instructions/c": "手順 C\n",
  "knowledge/d": "<!-- 頭の書き添え -->\n知識 D\n<!--\n複数行の書き添え\n-->\n\n<!-- 出所: 題（<https://example.com/>） -->\n",
};

beforeEach(() => {
  pack = mkdtempSync(join(tmpdir(), "assemble-"));
  for (const [name, text] of Object.entries(MATERIALS)) {
    mkdirSync(dirname(join(pack, "materials", name)), { recursive: true });
    writeFileSync(join(pack, "materials", `${name}.md`), text);
  }
});
afterEach(() => rmSync(pack, { recursive: true }));

function assemble(inputs: Record<string, string[]>) {
  const env = { PATH: process.env.PATH ?? "", PACK_DIR: pack, ...Object.fromEntries(Object.entries(inputs).map(([k, v]) => [`INPUTS_${k}`, JSON.stringify(v)])) };
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "assemble.ts")], { env });
  return { code: child.exitCode, stdout: child.stdout.toString(), stderr: child.stderr.toString() };
}

test("with: に書いた順に部品を後ろへ足し、本文を変えずに system と prompt の 2 本を返す", () => {
  const r = assemble({ SYSTEM: ["personas/a"], PROMPT: ["instructions/c", "policies/b"] });
  expect(r.code).toBe(0);
  expect(JSON.parse(r.stdout)).toEqual({
    system: MATERIALS["personas/a"],
    prompt: `${MATERIALS["instructions/c"]}\n${MATERIALS["policies/b"]}`,
  });
});

test("with: に followup があるときだけ、続きの問いの欄も返す", () => {
  expect(JSON.parse(assemble({ SYSTEM: [], PROMPT: [], FOLLOWUP: ["instructions/c"] }).stdout)).toEqual({ system: "", prompt: "", followup: MATERIALS["instructions/c"] });
  expect(Object.keys(JSON.parse(assemble({ SYSTEM: [], PROMPT: [] }).stdout))).toEqual(["system", "prompt"]);
});

test("部品ごとの範囲（parts）は、順につなぐと、返す文と同じになる", () => {
  const list = parts(pack, ["instructions/c", "policies/b"]);
  expect(list).toEqual([{ path: "instructions/c", text: MATERIALS["instructions/c"] ?? "" }, { text: "\n" }, { path: "policies/b", text: MATERIALS["policies/b"] ?? "" }]);
  const r = assemble({ SYSTEM: [], PROMPT: ["instructions/c", "policies/b"] });
  expect(JSON.parse(r.stdout).prompt).toBe(list.map((part) => part.text).join(""));
});

test("部品の中の Markdown のコメントは、前の空行ごと取り除いて渡す", () => {
  expect(JSON.parse(assemble({ SYSTEM: [], PROMPT: ["knowledge/d"] }).stdout).prompt).toBe("\n知識 D\n");
});

test("空の並びは、空の文字列になる", () => {
  expect(JSON.parse(assemble({ SYSTEM: [], PROMPT: ["personas/a"] }).stdout)).toEqual({ system: "", prompt: MATERIALS["personas/a"] });
});

test("無い部品を書くと、失敗して、何も返さない", () => {
  const r = assemble({ SYSTEM: ["personas/none"], PROMPT: [] });
  expect(r.code).not.toBe(0);
  expect(r.stdout).toBe("");
  expect(r.stderr).toContain(join("personas", "none")); // Windows では、パスの区切りが \\ で出る
});
