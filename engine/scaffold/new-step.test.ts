// ひな形（new-step.ts）を確かめる。作った直後のファイルが、そのまま検査を通ることと、在るファイルを上書きしないこと。
// フィクスチャの模擬実行（workflow-test）は Archon が要るので、ここでは確かめない（2026-12-09 に手で確かめた。続きの問いを選んだ形は 2026-12-11。組み立ての仕様の「ステップの型」）。
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check } from "../lint/rules";
import { newStep } from "./new-step";

function inRepo(run: (root: string) => void) {
  const root = mkdtempSync(join(tmpdir(), "new-step-"));
  try {
    Bun.spawnSync(["git", "init", "-q", root]);
    run(root);
  } finally {
    rmSync(root, { recursive: true });
  }
}

test("作った直後のファイルが、検査を通る", () => {
  inRepo((root) => {
    expect(newStep(root, "step-x")).toEqual(["arsenal/components/step-x.yaml", "arsenal/tests/components/step-x/assembled.stubs.yaml"]);
    Bun.spawnSync(["git", "-C", root, "add", "-A"]);
    expect(check(root)).toEqual([]);
    expect(readFileSync(join(root, "arsenal/components/step-x.yaml"), "utf8")).not.toMatch(/[&*]\w/); // YAML の参照（& と *）にしない
    expect(readFileSync(join(root, "arsenal/components/step-x.yaml"), "utf8")).not.toMatch(/^\s*(output_type|skills|plugins):/m); // 書かなくてよい欄は、ひな形に置かない
  });
});

test("続きの問いを選ぶと、続きのノードを置き、output_format を run と参照で 1 つにし、そのまま検査を通る", () => {
  inRepo((root) => {
    newStep(root, "step-x", true);
    Bun.spawnSync(["git", "-C", root, "add", "-A"]);
    expect(check(root)).toEqual([]);
    const text = readFileSync(join(root, "arsenal/components/step-x.yaml"), "utf8");
    const step = Bun.YAML.parse(text) as { returns: string; nodes: { id: string; output_format?: unknown }[] };
    expect(step.returns).toBe("followup");
    expect(step.nodes.map((node) => node.id)).toEqual(["assemble", "run", "followup"]);
    expect(text.match(/output_format: [&*]output_format/g)).toEqual(["output_format: &output_format", "output_format: *output_format"]); // 整形（biome）の形
    const example = Bun.YAML.parse(readFileSync(join(root, "arsenal/tests/components/step-x/assembled.stubs.yaml"), "utf8")) as Record<string, unknown>;
    expect([example.run, example.followup]).toEqual([{}, {}]);
  });
});

test("在るファイルは上書きせず、何も作らない", () => {
  inRepo((root) => {
    newStep(root, "step-x");
    writeFileSync(join(root, "arsenal/components/step-x.yaml"), "kept\n");
    expect(() => newStep(root, "step-x")).toThrow("もう在る");
    expect(readFileSync(join(root, "arsenal/components/step-x.yaml"), "utf8")).toBe("kept\n");
  });
});

test("名前が step-<名前> でなければ、作らない", () => {
  inRepo((root) => {
    for (const name of ["x", "step-X", ""]) expect(() => newStep(root, name)).toThrow("step-<名前>");
  });
});
