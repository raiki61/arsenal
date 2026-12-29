import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const finding = (problem: string) => ({ path: "src/a.ts", problem, reason: `Why ${problem}: "quotes", $VAR and 日本語 stay.` });
const lenses = { defects: { findings: [finding("one"), finding("two")] }, security: { findings: [finding("three")] } };
const ref = (lens: string, index: number) => ({ lens, index });
function run(units: [string, object[]][], dropped: object[], questions: object[] = []) {
  const path = join(mkdtempSync(join(tmpdir(), "attach-findings-")), "lenses.json");
  writeFileSync(path, JSON.stringify(lenses));
  const judged = { strain: "s", units: units.map(([key, findings]) => ({ key, label: "nit", findings })), questions, dropped };
  const child = Bun.spawnSync([process.execPath, join(import.meta.dir, "attach-findings.ts")], {
    env: { PATH: process.env.PATH ?? "", INPUTS_JUDGED: JSON.stringify(judged), INPUTS_LENSES: path },
  });
  expect(child.stderr.toString()).toBe("");
  return JSON.parse(child.stdout.toString());
}

test("束ねた指摘と落とした指摘を、元の全文に戻し、ほかの欄は変えない", () => {
  const out = run([["u", [ref("security", 0), ref("defects", 1)]]], [{ ...ref("defects", 0), why: "w" }]);
  expect(out).toEqual({
    strain: "s",
    units: [
      {
        key: "u",
        label: "nit",
        findings: [
          { lens: "security", finding: lenses.security.findings[0] },
          { lens: "defects", finding: lenses.defects.findings[1] },
        ],
      },
    ],
    questions: [],
    dropped: [{ lens: "defects", finding: lenses.defects.findings[0], why: "w" }],
    misplaced: { missing: [], repeated: [], unknown: [] },
  });
});

test("問いに束ねた指摘も、元の全文に戻し、使った物に数える", () => {
  const out = run([["u", [ref("defects", 0), ref("defects", 1)]]], [], [{ kind: "worth", question: "q", findings: [ref("security", 0)] }]);
  expect(out.questions).toEqual([{ kind: "worth", question: "q", findings: [{ lens: "security", finding: lenses.security.findings[0] }] }]);
  expect(out.misplaced).toEqual({ missing: [], repeated: [], unknown: [] });
});

test("どこにも無い指摘は、全文を missing に返す", () => {
  const out = run([["u", [ref("defects", 0)]]], []);
  expect(out.misplaced).toEqual({
    missing: [
      { lens: "defects", finding: lenses.defects.findings[1] },
      { lens: "security", finding: lenses.security.findings[0] },
    ],
    repeated: [],
    unknown: [],
  });
});

test("2 回出た指摘は、出た所のどれにも全文を残し、repeated に出た所を返す", () => {
  const out = run(
    [
      ["u", [ref("defects", 0), ref("security", 0)]],
      ["v", [ref("defects", 0)]],
    ],
    [
      { ...ref("defects", 1), why: "w" },
      { ...ref("security", 0), why: "w" },
    ],
  );
  expect(out.units.map((u: { findings: unknown[] }) => u.findings.length)).toEqual([2, 1]);
  expect(out.misplaced).toEqual({
    missing: [],
    repeated: [
      { lens: "defects", finding: lenses.defects.findings[0], places: ["unit u", "unit v"] },
      { lens: "security", finding: lenses.security.findings[0], places: ["unit u", "dropped"] },
    ],
    unknown: [],
  });
});

test("存在しない番号と目は、まとまりから外し、unknown に、指した所と落とした訳を返す", () => {
  const out = run([["u", [ref("defects", 0), ref("defects", 2), ref("constructor", 0)]]], [ref("defects", 1), ref("security", 0), { ...ref("nobody", 0), why: "w" }]);
  expect(out.units[0].findings).toEqual([{ lens: "defects", finding: lenses.defects.findings[0] }]);
  expect(out.dropped.length).toBe(2);
  expect(out.misplaced).toEqual({
    missing: [],
    repeated: [],
    unknown: [
      { lens: "defects", index: 2, place: "unit u" },
      { lens: "constructor", index: 0, place: "unit u" },
      { lens: "nobody", index: 0, place: "dropped", why: "w" },
    ],
  });
});
