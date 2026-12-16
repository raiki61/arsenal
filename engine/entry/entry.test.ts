// 会話の入口のスキルを作る所（entry.ts）を確かめる。ワークフローを足す、直す、消すと、check が違いを返し、書くとそろうこと。共通の手順には触らないこと。
import { expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { entrySkills } from "./entry";

const SOURCE = "---\n\nname: run-workflow\ndescription: 共通の手順\n---\n\n# 共通の手順\n\n## 1. 確かめる\n\n手順の本文。\n";

function inRepo(run: (root: string, put: (file: string, text: string) => void) => void) {
  const root = mkdtempSync(join(tmpdir(), "entry-"));
  const put = (file: string, text: string) => {
    mkdirSync(join(root, file, ".."), { recursive: true });
    writeFileSync(join(root, file), text);
  };
  try {
    put("skills/run-workflow/SKILL.md", SOURCE);
    run(root, put);
  } finally {
    rmSync(root, { recursive: true });
  }
}

test("足した、直した、消したワークフローの違いを check が返し、書くとそろう", () => {
  inRepo((root, put) => {
    put("arsenal/weapons/a.yaml", "name: a\ndescription: Does a.\nnodes: []\n");
    expect(entrySkills(root, true)).toEqual(["skills/a/SKILL.md"]); // 無い
    expect(entrySkills(root, false)).toEqual(["skills/a/SKILL.md"]);
    expect(entrySkills(root, true)).toEqual([]);
    const made = readFileSync(join(root, "skills/a/SKILL.md"), "utf8");
    expect(made).toContain("name: a\n");
    expect(made).toContain("Does a.");
    expect(made).toContain("手順の本文。");
    expect(made).not.toContain("# 共通の手順"); // 共通の手順の頭の見出しは、入口の見出しに替わる

    put("arsenal/weapons/a.yaml", "name: a\ndescription: Does a better.\nnodes: []\n");
    expect(entrySkills(root, true)).toEqual(["skills/a/SKILL.md"]); // 古い
    rmSync(join(root, "arsenal/weapons/a.yaml"));
    put("arsenal/weapons/b.yaml", "name: b\ndescription: Does b.\nnodes: []\n");
    expect(entrySkills(root, true)).toEqual(["skills/a/SKILL.md", "skills/b/SKILL.md"]); // ワークフローの無いスキルと、無いスキル
    entrySkills(root, false);
    expect(existsSync(join(root, "skills/a"))).toBe(false);
    expect(readFileSync(join(root, "skills/run-workflow/SKILL.md"), "utf8")).toBe(SOURCE);
    expect(entrySkills(root, true)).toEqual([]);
  });
});

test("tags に called-only を持つワークフローには入口を作らず、呼ばれるだけのワークフローには作る", () => {
  inRepo((root, put) => {
    put("arsenal/weapons/outer.yaml", "name: outer\ndescription: Does outer.\nnodes:\n  - id: call\n    workflow: inner\n  - id: also\n    workflow: alone\n");
    put("arsenal/weapons/inner.yaml", "name: inner\ntags: [called-only]\ndescription: Does inner.\nnodes: []\n");
    put("arsenal/weapons/alone.yaml", "name: alone\ndescription: Does alone.\nnodes: []\n");
    expect(entrySkills(root, false)).toEqual(["skills/alone/SKILL.md", "skills/outer/SKILL.md"]);
  });
});

test("description の無いワークフローは、作らずに止める", () => {
  inRepo((root, put) => {
    put("arsenal/weapons/a.yaml", "name: a\nnodes: []\n");
    expect(() => entrySkills(root, true)).toThrow("description が無い");
  });
});

test("説明は description の最初の段落だけで、全文は本文に入る", () => {
  inRepo((root, put) => {
    put("arsenal/weapons/a.yaml", "name: a\ndescription: >-\n  Does a.\n  Use it for a.\n\n  Pass --input x=<path>.\nnodes: []\n");
    entrySkills(root, false);
    const made = readFileSync(join(root, "skills/a/SKILL.md"), "utf8");
    expect(made).toContain('description: "arsenal のワークフロー a。Does a. Use it for a."\n');
    expect(made).toContain("Does a. Use it for a.\n\nPass --input x=<path>.\n");
  });
});

test("説明が上限を超える description は、作らずに止める", () => {
  inRepo((root, put) => {
    const long = "x".repeat(1024 - [..."arsenal のワークフロー a。"].length);
    put("arsenal/weapons/a.yaml", `name: a\ndescription: >-\n  ${long}\n\n  ${long}y\nnodes: []\n`);
    expect(entrySkills(root, true)).toEqual(["skills/a/SKILL.md"]); // 上限ちょうどは通る
    put("arsenal/weapons/a.yaml", `name: a\ndescription: >-\n  ${long}y\nnodes: []\n`);
    expect(() => entrySkills(root, true)).toThrow("entry-description-fits");
  });
});
