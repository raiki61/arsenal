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
    put("weapons/a.yaml", "name: a\ndescription: Does a.\nnodes: []\n");
    expect(entrySkills(root, true)).toEqual(["skills/a/SKILL.md"]); // 無い
    expect(entrySkills(root, false)).toEqual(["skills/a/SKILL.md"]);
    expect(entrySkills(root, true)).toEqual([]);
    const made = readFileSync(join(root, "skills/a/SKILL.md"), "utf8");
    expect(made).toContain("name: a\n");
    expect(made).toContain("Does a.");
    expect(made).toContain("手順の本文。");
    expect(made).not.toContain("# 共通の手順"); // 共通の手順の頭の見出しは、入口の見出しに替わる

    put("weapons/a.yaml", "name: a\ndescription: Does a better.\nnodes: []\n");
    expect(entrySkills(root, true)).toEqual(["skills/a/SKILL.md"]); // 古い
    rmSync(join(root, "weapons/a.yaml"));
    put("weapons/b.yaml", "name: b\ndescription: Does b.\nnodes: []\n");
    expect(entrySkills(root, true)).toEqual(["skills/a/SKILL.md", "skills/b/SKILL.md"]); // ワークフローの無いスキルと、無いスキル
    entrySkills(root, false);
    expect(existsSync(join(root, "skills/a"))).toBe(false);
    expect(readFileSync(join(root, "skills/run-workflow/SKILL.md"), "utf8")).toBe(SOURCE);
    expect(entrySkills(root, true)).toEqual([]);
  });
});

test("description の無いワークフローは、作らずに止める", () => {
  inRepo((root, put) => {
    put("weapons/a.yaml", "name: a\nnodes: []\n");
    expect(() => entrySkills(root, true)).toThrow("description が無い");
  });
});
