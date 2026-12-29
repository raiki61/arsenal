// 検査の定義（rules.ts）を確かめる。確かめ方と例の足し方は、開発ルール（docs/rules.md）の「検査そのものを確かめる範囲」にある。
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { check, rules } from "./rules";

// 例のファイルを一時のリポジトリに置いて、検査にかける。返すのは、場所と定義の名前まで（文面は比べない）。
function checkTree(files: Record<string, string>): string[] {
  const root = mkdtempSync(join(tmpdir(), "lint-"));
  try {
    Bun.spawnSync(["git", "init", "-q", root]);
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), text);
    }
    Bun.spawnSync(["git", "-C", root, "add", "-A"]);
    return check(root).map((error) => error.slice(0, error.indexOf("]") + 1));
  } finally {
    rmSync(root, { recursive: true });
  }
}

// 例。file に text を置くと、errors のとおりに報告される。見落としが見つかったら、テストを足さずに、ここに例を足す。
type Example = { file: string; text: string; errors: string[] };
const cases: Example[] = [
  { file: "arsenal/prompts/bad.sh", text: "# コード\n", errors: ["arsenal/prompts/bad.sh: error[content-is-not-code]"] },
  { file: "engine/bad.sh", text: "# TypeScript 以外\n", errors: ["engine/bad.sh: error[code-is-typescript]"] },
  { file: "engine/launch/arsenal.test.ts", text: "export {};\n", errors: [] },
  // 通る例（直し方で置いてよいと約束した物）: 再生のページの殻
  { file: "engine/replay/template/style.css", text: "a { color: red; }\n", errors: [] },
  { file: "arsenal/scripts/pkg.ts", text: 'import { z } from "zod";\n', errors: ['arsenal/scripts/pkg.ts:1（from "）: error[script-node-no-packages]'] },
  // 見落とした書き方（展開すると、スクリプトの置き場の外は写らない）
  { file: "engine/assemble/up.ts", text: 'import { b } from "./../b";\n', errors: ['engine/assemble/up.ts:1（from "）: error[script-node-no-packages]'] },
  // 通る例（直し方で使ってよいと約束した書き方）: 標準の機能、同じフォルダのファイル、Archon が渡す物
  { file: "arsenal/scripts/ok.ts", text: 'import { join } from "node:path";\nimport { a } from "./a";\nimport { input } from "archon:script";\n', errors: [] },
  { file: "arsenal/weapons/w-env.yaml", text: "env: { CLAUDE_CONFIG_DIR: /x }\n", errors: ["arsenal/weapons/w-env.yaml:1（CLAUDE_CONFIG_DIR）: error[config-dir-not-set]"] },
  // 名指ししてはいけない物（上の例のワークフロー w-env）の名前を持つ。2 行目は、名前を含む別の語なので当たらない。
  { file: "arsenal/aliases.yaml", text: "aliases: { fast: {} }\n# w-envelope、xw-env\n# w-env から呼ぶ\n", errors: ["arsenal/aliases.yaml:3（w-env）: error[naming-follows-direction]"] },
  // 誤って失敗した書き方を直した例: 1 語のスクリプトの名前（上の例の arsenal/scripts/ok.ts）と 1 語の別名（上の例の fast）が、コードのふつうの語に当たっていた
  { file: "engine/ok-word.ts", text: "const fast = res.ok;\n", errors: [] },
  // 型から外れたステップ: ノードの名前が違う、無い部品を指す、context: fresh が無い、型に無いキー（JavaScript の組み込みの名前）がある、
  // 任意の欄の値が違う（スキルが並びでない）、札の形が出力の形の正本と違う。
  {
    file: "arsenal/components/step-bad.yaml",
    text: `name: step-bad
description: d
inputs: { input: { description: d } }
returns: run
constructor: x
nodes:
  - id: build
    script: assemble
    runtime: bun
    with: { system: [adapters/none], prompt: [], input: "" }
    output_format: { type: object, properties: { system: { type: string }, prompt: { type: string } }, required: [system, prompt] }
  - id: run
    depends_on: [assemble]
    model: "@x"
    allowed_tools: [Read]
    skills: some-skill
    output_type: other
    systemPrompt: $assemble.output.system
    prompt: |
      $assemble.output.prompt

      # 入力
      $INPUTS.input
    output_format: { type: object }
`,
    errors: [
      'arsenal/components/step-bad.yaml（nodes.0.id: "assemble" でない（"build"））: error[step-has-the-shape]',
      "arsenal/components/step-bad.yaml（nodes.0.with.system.0: arsenal/prompts/adapters/none.md が無い）: error[step-has-the-shape]",
      "arsenal/components/step-bad.yaml（nodes.1.context: 無い）: error[step-has-the-shape]",
      "arsenal/components/step-bad.yaml（constructor: 型に無いキー）: error[step-has-the-shape]",
      'arsenal/components/step-bad.yaml（nodes.1.skills: 並びでない（"some-skill"））: error[step-has-the-shape]',
      'arsenal/components/step-bad.yaml（nodes.1.output_format: arsenal/output-types.yaml の "other" の形と同じでない）: error[output-matches-its-type]',
    ],
  },
  // 続きの問いを持つステップ: returns が followup でない、組み立ての with: に followup の並びが無い、続きのノードの値が run と違う（キャッシュが外れる）。
  {
    file: "arsenal/components/step-follow.yaml",
    text: `name: step-follow
description: d
inputs: { input: { description: d } }
returns: run
nodes:
  - id: assemble
    script: assemble
    runtime: bun
    with: { system: [], prompt: [], input: "" }
    output_format: { type: object, properties: { system: { type: string }, prompt: { type: string }, followup: { type: string } }, required: [system, prompt, followup] }
  - id: run
    depends_on: [assemble]
    context: fresh
    model: "@x"
    allowed_tools: [Read]
    systemPrompt: $assemble.output.system
    prompt: |
      $assemble.output.prompt

      # 入力
      $INPUTS.input
    output_format: { type: object, properties: { a: { type: string } } }
  - id: followup
    depends_on: [run]
    context: { resume: run }
    model: "@x"
    allowed_tools: [Read]
    systemPrompt: $assemble.output.system
    prompt: |
      $assemble.output.followup
    output_format: { type: object, properties: { b: { type: string } } }
`,
    errors: [
      'arsenal/components/step-follow.yaml（returns: "followup" でない（"run"））: error[step-has-the-shape]',
      "arsenal/components/step-follow.yaml（nodes.0.with.followup: 無い）: error[step-has-the-shape]",
      "arsenal/components/step-follow.yaml（nodes.2.output_format.properties.b: 型に無いキー）: error[step-has-the-shape]",
      "arsenal/components/step-follow.yaml（nodes.2.output_format.properties.a: 無い）: error[step-has-the-shape]",
    ],
  },
  // PR #174 で写された形: 観点の選び方の 1 文が、段落の中と箇条の中にある。
  {
    file: "arsenal/prompts/core/cut.md",
    text: "# 手順\n\n分野を切る。観点は、観点の知識のうち、見出しのかっこの中の名前が渡された名前と同じ物を使う。\n",
    errors: ["arsenal/prompts/core/cut.md:3（観点は、観点の知識のうち、見出しのかっこの中の名前が渡された名前と同じ物を使う）: error[material-not-copied]"],
  },
  {
    file: "arsenal/prompts/core/find.md",
    text: "- 観点は、観点の知識のうち、見出しのかっこの中の名前が渡された名前と同じ物を使う。\n",
    errors: ["arsenal/prompts/core/find.md:1（観点は、観点の知識のうち、見出しのかっこの中の名前が渡された名前と同じ物を使う）: error[material-not-copied]"],
  },
  // PR #174 で入った形: 試しの答えの語が、部品の例にある。
  { file: "arsenal/tests/weapons/w-env/overnight.trial.yaml", text: "input: 夜またぎの相談\nanswers: [手で今すぐ動かせる]\n", errors: [] },
  {
    file: "arsenal/prompts/core/ours.md",
    text: "前提を挙げる（例: あるジョブが手で今すぐ動かせるか）。\n",
    errors: ["arsenal/prompts/core/ours.md:1（手で今すぐ動かせる）: error[material-not-answer]"],
  },
  { file: "arsenal/output-types.yaml", text: "other: { type: object, properties: { x: { type: string } } }\n", errors: [] },
  { file: "arsenal/components/step-broken.yaml", text: "nodes: [\n", errors: ["arsenal/components/step-broken.yaml: error[cannot-check]"] },
];
// 表は、一時のリポジトリごとの組に分ける。上の例と同じリポジトリに置けない例は、別の組に置く。
// 形の違う arsenal/aliases.yaml（aliases: が対応表でない）: 別名を見る名指しの検査が、黙って通さずに、置き場ごとに止まる。上の例は、正しい arsenal/aliases.yaml を使う。
const trees: Example[][] = [
  cases,
  [
    {
      file: "arsenal/aliases.yaml",
      text: "aliases: []\n",
      errors: ["engine: error[cannot-check]", "arsenal/weapons: error[cannot-check]", "arsenal/scripts: error[cannot-check]", "arsenal/prompts: error[cannot-check]"],
    },
  ],
  // ワークフローを呼ぶ段: 必ず返す欄の 1 つを読み忘れ、返す形に無い欄を読む段は止まる。返す段が include: の段なら、取り込むステップの形で比べる。
  // 通る例（直し方で約束した物）: 出力の全体をスクリプトにも渡す段（読み忘れを見ない）と、fan_out の段と、差し替えを置かない段。
  [
    {
      file: "arsenal/weapons/inner.yaml",
      text: "name: inner\nreturns: out\nnodes:\n  - id: out\n    script: s\n    output_format: { type: object, required: [a, b] }\n",
      errors: [],
    },
    {
      file: "arsenal/weapons/outer.yaml",
      text: 'name: outer\nnodes:\n  - id: c\n    workflow: inner\n  - id: j\n    script: s\n    with: { x: "$c.output.a $c.output.z" }\n',
      errors: [
        'arsenal/weapons/outer.yaml（nodes.0: inner が必ず返す欄 "b" を読んでいない）: error[reads-all-returned-fields]',
        'arsenal/weapons/outer.yaml（nodes.0: inner の返す形に無い欄 "z" を読んでいる）: error[reads-all-returned-fields]',
      ],
    },
    {
      file: "arsenal/weapons/whole.yaml",
      text: "name: whole\nnodes:\n  - id: c\n    workflow: inner\n  - id: f\n    workflow: inner\n    fan_out: { items: [] }\n  - id: j\n    script: s\n    with: { x: $c.output, w: $c.output.a, y: $f.output.a }\n",
      errors: [],
    },
    {
      file: "arsenal/weapons/viastep.yaml",
      text: "name: viastep\nreturns: run\nnodes:\n  - id: run\n    include: step-out\n",
      errors: [],
    },
    {
      file: "arsenal/components/step-out.yaml",
      text: `name: step-out
description: d
inputs: { input: { description: d } }
returns: run
nodes:
  - id: assemble
    script: assemble
    runtime: bun
    with: { system: [], prompt: [], input: "" }
    output_format: { type: object, properties: { system: { type: string }, prompt: { type: string } }, required: [system, prompt] }
  - id: run
    depends_on: [assemble]
    context: fresh
    model: "@x"
    allowed_tools: [Read]
    systemPrompt: $assemble.output.system
    prompt: |
      $assemble.output.prompt

      # 入力
      $INPUTS.input
    output_format: { type: object, properties: { p: { type: string }, q: { type: string } }, required: [p] }
`,
      errors: [],
    },
    {
      file: "arsenal/weapons/callstep.yaml",
      text: 'name: callstep\nnodes:\n  - id: v\n    workflow: viastep\n  - id: j\n    script: s\n    with: { x: "$v.output.q" }\n',
      errors: ['arsenal/weapons/callstep.yaml（nodes.0: viastep が必ず返す欄 "p" を読んでいない）: error[reads-all-returned-fields]'],
    },
    // ステップを取り込むノードに、前のノードの出力を丸ごと渡す: 見出しの下、繰り返しの中、前の回の出力、if_skipped の付いた形。
    {
      file: "arsenal/weapons/asks.yaml",
      text: `name: asks
nodes:
  - id: a
    include: step-out
    with:
      input: |
        ## 差分のファイル
        $the-change.output

        ## 目的
        $purpose.output.path
  - id: rounds
    loop_group:
      nodes:
        - id: b
          include: step-out
          with: { input: "$LOOP_PREV.check.output $LOOP_PREV.check.output.why" }
  - id: d
    include: step-out
    with: { input: { from: $a.output, if_skipped: "" } }
`,
      errors: [
        'arsenal/weapons/asks.yaml（nodes.0: ノード "a" に $the-change.output を丸ごと渡している）: error[step-input-picks-fields]',
        'arsenal/weapons/asks.yaml（nodes.1.loop_group.nodes.0: ノード "b" に $LOOP_PREV.check.output を丸ごと渡している）: error[step-input-picks-fields]',
        'arsenal/weapons/asks.yaml（nodes.2: ノード "d" に $a.output を丸ごと渡している）: error[step-input-picks-fields]',
      ],
    },
    // フィクスチャの差し替えの値: 返す欄が欠け、返さない欄がある値は止まる。差し替えを置かない段は見ない。
    {
      file: "arsenal/tests/weapons/outer/miss.stubs.yaml",
      text: "c: { a: 1, z: 2 }\nj: {}\n",
      errors: [
        'arsenal/tests/weapons/outer/miss.stubs.yaml（c: inner が必ず返す欄 "b" が無い）: error[stubs-have-returned-fields]',
        'arsenal/tests/weapons/outer/miss.stubs.yaml（c: inner の返す形に無い欄 "z" がある）: error[stubs-have-returned-fields]',
      ],
    },
    { file: "arsenal/tests/weapons/outer/failed.stubs.yaml", text: "j: {}\n", errors: [] },
  ],
];
const expected = trees.flatMap((tree) => tree.flatMap((example) => example.errors));

test("例を調べた結果の全部が、期待と一致する", () => {
  const actual = trees.flatMap((tree) => checkTree(Object.fromEntries(tree.map(({ file, text }) => [file, text]))));
  expect(actual.sort()).toEqual([...expected].sort());
});

// 対象のディレクトリだけが違う同じ名前と同じ上限の定義は、1 つだけ確かめる（docs/rules.md の「検査そのものを確かめる範囲」）。上限が違えば、それぞれ確かめる。
const sized = [...new Map(rules.filter((rule) => rule.maxLines !== undefined).map((rule) => [`${rule.id}/${rule.maxLines}`, rule])).values()];

for (const id of new Set(rules.filter((rule) => rule.maxLines === undefined).map((rule) => rule.id))) {
  test(`${id}: 違反する例がある`, () => {
    expect(expected.filter((line) => line.endsWith(`error[${id}]`))).not.toBeEmpty();
  });
}

for (const rule of sized) {
  // 合計で数える検査は、ファイルを分けても数えることを確かめるために、2 本に分けて置く。
  const tree = (lines: number): Record<string, string> => {
    const first = rule.per === "dir" ? Math.floor(lines / 2) : 0;
    return { [`${rule.dir}/a.ts`]: "//\n".repeat(first), [`${rule.dir}/b.ts`]: "//\n".repeat(lines - first) };
  };
  const over = (lines: number) => checkTree(tree(lines)).filter((error) => error.endsWith(`error[${rule.id}]`));
  test(`${rule.id}（${rule.dir}）: 上限ちょうどは通り、1 行超えると失敗する`, () => {
    expect(over(rule.maxLines)).toBeEmpty();
    expect(over(rule.maxLines + 1)).toHaveLength(1);
  });
}
