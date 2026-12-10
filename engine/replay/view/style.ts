// 実行の再生のページの CSS。HTML の style に入る。
// 見た目は、オーナーが選んだデザイナーの試作のまま。見た目を変えるときは、試作の見た目を基準にする。決まりは画面の部品の順に並べ、同じ選び方は 1 か所にだけ書く。色、字の大きさ、字体、幅の上限は、頭の :root の名前の付いた値から引く。
// CSS のファイルにしない訳は、流れの図の CSS（engine/figure/style.ts の頭）と同じ: engine/ のコードは TypeScript だけにする決まり（検査 code-is-typescript）。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。

export const STYLE = `
/* 名前の付いた値。灰の段と藍（--accent）は流れの図と同じ。ほかの色は、試作が使った Tailwind の色の段の名前で呼ぶ */
:root {
  --ink: #0f172a;
  --body: #334155;
  --slate-600: #475569;
  --muted: #64748b;
  --faint: #94a3b8;
  --slate-300: #cbd5e1;
  --line: #e2e8f0;
  --soft: #f1f5f9;
  --bg: #f8fafc;
  --paper: #fff;
  --accent: #4f46e5;
  --indigo-50: #eef2ff;
  --indigo-100: #e0e7ff;
  --indigo-200: #c7d2fe;
  --indigo-500: #6366f1;
  --indigo-700: #4338ca;
  --indigo-800: #3730a3;
  --sent: #f4f6ff;
  --ok: #059669;
  --emerald-50: #ecfdf5;
  --emerald-100: #d1fae5;
  --emerald-200: #a7f3d0;
  --emerald-300: #6ee7b7;
  --emerald-500: #10b981;
  --emerald-700: #047857;
  --emerald-800: #065f46;
  --warn: #b45309;
  --amber-50: #fffbeb;
  --amber-100: #fef3c7;
  --amber-200: #fde68a;
  --amber-300: #fcd34d;
  --amber-500: #f59e0b;
  --amber-800: #92400e;
  --data: #fffaf0;
  --red-50: #fef2f2;
  --red-100: #fee2e2;
  --red-200: #fecaca;
  --red-300: #fca5a5;
  --red-400: #f87171;
  --red-500: #ef4444;
  --red-600: #dc2626;
  --red-700: #b91c1c;
  --shade: 15, 23, 42; /* 影と薄い地の色（--ink）の成分。透かして使う */
  --accent-rgb: 79, 70, 229;
  --ok-rgb: 5, 150, 105;
  --paper-rgb: 255, 255, 255;
  --font: Inter, "Noto Sans JP", "Hiragino Sans", system-ui, sans-serif;
  --ui: system-ui, sans-serif;
  --mono: ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, "Noto Sans Mono", monospace;
  --mono-short: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  --mono-plain: ui-monospace, monospace;
  --text-title: 18px;
  --text-heading: 15px;
  --text-read: 14px;
  --text-sent: 13.5px;
  --text-name: 13px;
  --text-hint: 12.5px;
  --text-ui: 12px;
  --text-small: 11.5px;
  --text-note: 11px;
  --text-label: 10.5px;
  --text-tiny: 10px;
  --text-micro: 9.5px;
  --text-ai-disc: 8.5px;
  --gutter: 36px; /* 会話の列の、送り手の印の欄の幅 */
  --measure: 720px; /* 会話の文の、1 行の長さの上限 */
  --turn: 840px; /* 会話の 1 通の幅の上限 */
}

/* 色は全部ページの側で決め、見る側の既定に任せない。VS Code のビューアは、暗いテーマのとき、ページの前に暗い画面の色（字、code、a、blockquote、kbd）を足し、地を透明にするので、
   配色を明るい物と宣言し（ボタン、スクロールバーなどの既定の色）、根の地と字を決め、ビューアが色を足す要素は、親の字の色を継いで地を持たない形に戻す（地の要る物は、後の決まりが地を持つ） */
* { box-sizing: border-box; }
html { color-scheme: light; color: var(--ink); background: var(--bg); }
html, body { margin: 0; overflow: hidden; }
body { font-family: var(--font); color: var(--ink); background: var(--bg); }
a, code, kbd, blockquote { color: inherit; background: none; }

/* 画面の枠。VS Code のビューアは body の中身を div で包むので、枠が窓の大きさを自分で持つ */
#app { position: fixed; inset: 0; display: grid; grid-template-rows: auto auto minmax(0, 1fr) auto; grid-template-columns: minmax(0, 1fr); overflow: hidden; }
header { display: flex; align-items: baseline; gap: 14px; padding: 10px 20px; background: var(--paper); border-bottom: 1px solid var(--line); }
header .tag { font-size: var(--text-label); font-weight: 700; letter-spacing: 2.5px; color: var(--accent); }
header h1 { margin: 0; font-size: var(--text-title); letter-spacing: -0.3px; white-space: nowrap; }
header .meta { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 2px 16px; min-width: 0; margin-left: auto; font-size: var(--text-ui); color: var(--muted); font-variant-numeric: tabular-nums; }
header .meta > span { white-space: nowrap; }
header b { color: var(--ink); }
#status.bad { color: var(--red-700); }
#failure { grid-column: 1; padding: 5px 20px; font-size: var(--text-ui); color: var(--red-700); background: var(--red-50); border-bottom: 1px solid var(--red-200); }
#failure:empty { padding: 0; border: 0; }
#main { display: grid; grid-template-columns: minmax(0, 1fr) clamp(440px, 64vw, 1100px); min-height: 0; }

/* ステップの一覧 */
#roster { padding: 6px 8px; overflow: auto; background: var(--paper); container-type: inline-size; }
.row { display: grid; grid-template-columns: 10px 118px minmax(0, 1fr) auto; gap: 8px; align-items: baseline; padding: 4px 8px; border-radius: 7px; font-size: var(--text-ui); cursor: pointer; }
/* 失敗した行は、記録の失敗の行と同じ琥珀の枠と字にする（試作では、記録の失敗の行の決まりが、同じ名前の行にも当たっていた） */
.row.fail { align-self: stretch; margin-top: 10px; border: 1px solid var(--amber-200); border-radius: 8px; color: var(--warn); background: var(--amber-50); overflow-wrap: anywhere; }
.row:hover { background: var(--soft); }
.row.sel { background: var(--indigo-50); }
.row.hov { background: var(--soft); }
.row:focus-visible { outline: 2px solid var(--indigo-500); }
.row .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--line); }
.row.run .dot { background: var(--accent); animation: blink 1.2s infinite; }
.row.done .dot { background: var(--ok); }
.row.fail .dot { background: var(--red-600); }
@keyframes blink { 50% { opacity: .35; } }
.row .nm { min-width: 0; font-weight: 700; overflow-wrap: anywhere; }
.row.exec .nm { font-weight: 500; }
.row.wait .nm { color: var(--faint); }
.row.skip .nm { color: var(--faint); text-decoration: line-through; }
.row .last { min-width: 0; font-size: var(--text-small); overflow-wrap: normal; color: var(--muted); }
.row .st { font-size: var(--text-note); color: var(--muted); font-variant-numeric: tabular-nums; }
@container (max-width: 400px) {
  .row { grid-template-columns: 10px minmax(0, 1fr) auto; row-gap: 0; }
  .row > :nth-child(2) { grid-column: 2; grid-row: 1; }
  .row > :last-child { grid-column: 3; grid-row: 1; }
  .row .last { grid-column: 2 / 4; grid-row: 2; font-size: var(--text-ui); }
}

/* 右の欄: 見出し、飛び先の一覧、会話の列 */
#side { position: relative; display: grid; grid-template-rows: auto auto minmax(0, 1fr); min-height: 0; background: var(--bg); border-left: 1px solid var(--line); }
#thead { display: flex; align-items: center; gap: 10px; padding: 9px 14px; background: var(--paper); border-bottom: 1px solid var(--line); }
#tName { font-size: var(--text-heading); }
#tState { font-size: var(--text-ui); font-weight: 700; color: var(--muted); font-variant-numeric: tabular-nums; }
#thead .sp { margin-left: auto; }
#jump { padding: 6px 24px 8px; background: var(--paper); border-bottom: 1px solid var(--line); }
#jump:empty { display: none; }
#jump .grp { display: grid; grid-template-columns: 82px minmax(0, 1fr); gap: 2px 4px; align-items: baseline; margin-top: 3px; }
#jump .gl { font-size: var(--text-tiny); font-weight: 700; letter-spacing: .6px; text-transform: uppercase; color: var(--faint); }
#jump .gi { display: flex; flex-wrap: wrap; gap: 2px 10px; align-items: center; }
#jump button, #jump .ent { display: inline-flex; align-items: center; gap: 5px; padding: 1px 8px; border: 0; border-radius: 4px; font: 500 var(--text-small)/1.5 var(--ui); color: var(--body); background: var(--soft); }
#jump button { flex: none; white-space: nowrap; cursor: pointer; }
#jump button.ans { font-weight: 600; color: var(--emerald-800); background: var(--emerald-100); }
#jump button.old { color: var(--muted); }
#jump button.amb { font-family: var(--mono-short); font-size: var(--text-note); }
#jump button.amb::before { content: ""; display: inline-block; width: 6px; height: 6px; margin-right: 5px; border-radius: 50%; vertical-align: 1px; background: var(--amber-500); }
#jump .ent { padding: 1px 4px 1px 6px; }
#jump .ent button.sm { padding: 0 4px; font-size: var(--text-note); color: var(--indigo-700); background: none; }
#jump button.here, #jump .ent button.here { font-weight: 600; color: var(--indigo-800); background: var(--indigo-100); }
#thread { display: flex; flex-direction: column; min-height: 0; padding: 0 28px 80px; overflow-y: auto; scroll-padding-top: 44px; container-type: inline-size; }
#thread:focus { outline: none; }
.newer { position: absolute; right: 28px; bottom: 16px; z-index: 5; padding: 6px 14px; border: 0; border-radius: 999px; font: 600 var(--text-ui)/1 var(--ui); color: var(--paper); background: var(--accent); box-shadow: 0 4px 12px rgba(var(--shade), .18); cursor: pointer; }
.hint { margin-top: 30px; font-size: var(--text-hint); text-align: center; color: var(--faint); }
.hint .linkish { padding: 0; border: 0; font: inherit; font-weight: 600; color: var(--accent); background: none; cursor: pointer; }

/* 文（Markdown の小さな一部） */
.md { white-space: pre-wrap; }
.md .h { display: block; margin: 22px 0 6px; font-size: var(--text-heading); font-weight: 600; color: var(--ink); }
.md > .h:first-child { margin-top: 0; }
.md .gap { display: block; height: 10px; }
.md .li { display: grid; grid-template-columns: 1.4em minmax(0, 1fr); margin: 2px 0; }
.md .li .mk { color: var(--faint); font-variant-numeric: tabular-nums; }
.md b { font-weight: 700; }
.md code { padding: 1px 4px; border-radius: 4px; font-family: var(--mono-plain); font-size: .88em; background: rgba(var(--shade), .06); }
.md pre { margin: 8px 0; padding: 10px 12px; border-radius: 8px; font: var(--text-ui)/1.55 var(--mono); white-space: pre-wrap; overflow-wrap: anywhere; color: var(--ink); background: var(--soft); }
.md pre .add { color: var(--emerald-700); }
.md pre .del { color: var(--red-700); }
.md .tbl { display: block; font: var(--text-hint)/1.6 var(--mono); white-space: pre; overflow-x: auto; }
/* 送った文の塊と答えの中の文は、読む幅に収める。値の記号の塊で、文の後に来る値は、文より広い幅まで使う */
.part > .md + * { max-width: var(--measure); }
.bub .md { max-width: 44em; }

/* 形のある値（答えと、渡した値）: 短い値は札、欄は名前と値の 2 列、並びは番号の列と中身 */
.obj { min-width: 0; }
.chips { display: flex; flex-wrap: wrap; gap: 4px; margin: 2px 0 4px; }
.chip2 { padding: 1px 7px; border-radius: 4px; font-size: var(--text-ui); color: var(--body); background: var(--soft); }
.chip2 b { margin-right: 4px; font-size: var(--text-label); font-weight: 500; color: var(--muted); }
.f { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 2px 12px; align-items: baseline; margin-top: 8px; }
.f.nest { display: block; margin-top: 14px; }
.f > .k { font-size: var(--text-ui); font-weight: 500; color: var(--muted); }
.f > .k.sec { margin: 16px 0 4px; font-weight: 600; color: var(--body); }
.f > .md { color: var(--slate-600); }
.code { display: inline-block; width: fit-content; max-width: 100%; padding: 2px 8px; border-radius: 6px; font: var(--text-ui)/1.55 var(--mono); white-space: pre-wrap; color: var(--ink); background: var(--soft); }
.sl { margin: 0; padding-left: 20px; }
.sl li { margin: 2px 0; }
.empty { font-style: italic; color: var(--muted); }
.cards { display: flex; flex-direction: column; margin-top: 2px; }
.cards > .card { display: grid; grid-template-columns: minmax(3ch, max-content) minmax(0, 1fr); column-gap: 10px; align-items: baseline; padding: 20px 0; border-top: 1px solid var(--line); }
.cards > .card:first-child { padding-top: 6px; border-top: 0; }
.n { min-width: 3ch; font: 700 var(--text-ui)/1.5 var(--ui); font-variant-numeric: tabular-nums; text-align: right; color: var(--body); }

/* 列の中の 1 行の物: 記録の無い間、やり直し、失敗、飛ばし */
.lull { align-self: flex-start; margin-top: 8px; padding: 0 0 0 var(--gutter); font-size: var(--text-small); color: var(--muted); font-variant-numeric: tabular-nums; }
.round { align-self: stretch; margin-top: 14px; padding-top: 4px; border-top: 2px solid var(--line); font-size: var(--text-note); font-weight: 800; letter-spacing: 1px; text-transform: uppercase; color: var(--muted); }
.err { align-self: stretch; margin-top: 10px; padding: 6px 10px; border: 1px solid var(--red-200); border-radius: 8px; font: var(--text-ui)/1.5 var(--mono-plain); white-space: pre-wrap; overflow-wrap: anywhere; color: var(--red-700); background: var(--red-50); }
:where(#thread) .fail { align-self: stretch; margin-top: 10px; padding: 5px 10px; border: 1px solid var(--amber-200); border-radius: 8px; font-size: var(--text-ui); overflow-wrap: anywhere; color: var(--warn); background: var(--amber-50); }

/* ツールの呼び出し: 呼んだ者の印、道具、引数、時刻の表。同じ者が続く行は、印の代わりに縦の線 */
.tools { align-self: flex-start; width: 100%; max-width: var(--turn); margin-top: 6px; font: var(--text-ui)/1.5 var(--mono); color: var(--body); overflow-wrap: anywhere; }
.tools > div { display: grid; grid-template-columns: var(--gutter) 48px minmax(0, 1fr) auto; gap: 0 8px; align-items: baseline; padding: 1px 0; }
.tools .tn { font-size: var(--text-small); font-weight: 500; color: var(--ink); }
.tools .dir { font-size: var(--text-small); color: var(--faint); }
.tools .base { display: inline-block; font-weight: 600; white-space: nowrap; color: var(--ink); }
.tools .at { padding-right: 16px; font: var(--text-note)/1.6 var(--ui); font-variant-numeric: tabular-nums; color: var(--faint); }
/* 番号の丸（サブエージェント）。色（--c）は、丸か、その親に置く 。置き場ごとに大きさを変える */
.disc { display: inline-flex; flex: none; align-items: center; justify-content: center; width: 17px; height: 17px; border-radius: 50%; font: 700 var(--text-label)/1 var(--ui); color: var(--paper); background: var(--c); }
.who .disc { width: 16px; height: 16px; font-size: var(--text-tiny); }
.ent .disc { width: 15px; height: 15px; font-size: var(--text-micro); }
.lull .disc { width: 15px; height: 15px; font-size: var(--text-micro); vertical-align: -2px; }
.tools .disc { width: 18px; height: 18px; margin-left: 3px; font-size: var(--text-tiny); }
.tools .disc.ai { width: 20px; margin-left: 2px; border-radius: 6px; font-size: var(--text-ai-disc); background: var(--body); }
.tools .disc.rep { align-self: stretch; width: 2px; height: 100%; min-height: 22px; margin-left: 11px; border-radius: 0; font-size: 0; }

/* 通 1 つ: 左の欄に送り手の印、右にカード（頭の行と本文） */
.msg { display: grid; grid-template-columns: var(--gutter) minmax(0, 1fr); align-self: flex-start; width: 100%; max-width: var(--turn); margin: 16px 0 0; font-size: var(--text-read); line-height: 1.8; }
.msg.new { animation: rise .35s ease both; }
@keyframes rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
/* ワークフローが送った文の後は、線で区切る */
.msg.wf + :not(.wf) { margin-top: 20px; padding-top: 18px; border-top: 1px solid var(--line); border-radius: 0; }
.av { position: sticky; top: 8px; align-self: start; display: flex; align-items: center; justify-content: center; width: 24px; height: 24px; margin-top: 7px; border-radius: 7px; font: 700 var(--text-tiny)/1 var(--ui); color: var(--paper); }
.av.wfav { background: var(--accent); }
.av.aiav { background: var(--body); }
.av.sav { border-radius: 50%; font-size: var(--text-note); background: var(--c); }
.bub { border-radius: 8px; color: var(--body); background: var(--paper); box-shadow: 0 1px 3px rgba(var(--shade), .08), 0 0 0 1px rgba(var(--shade), .05); overflow-wrap: anywhere; }
.msg.wf .bub { border-radius: 12px; font-size: var(--text-sent); line-height: 1.7; background: none; box-shadow: none; }
.msg.answer .bub { box-shadow: inset 3px 0 0 var(--emerald-500), 0 1px 3px rgba(var(--shade), .08), 0 0 0 1px rgba(var(--shade), .05); }
.msg.answer:has(.role.old) .bub { box-shadow: 0 0 0 1px rgba(var(--shade), .06); }
.who { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; gap: 8px; padding: 7px 16px; border-radius: 8px 8px 0 0; font-size: var(--text-ui); letter-spacing: .2px; color: var(--muted); background: var(--paper); box-shadow: 0 1px 0 var(--line), 0 8px 10px -8px rgba(var(--shade), .18); }
.msg.out .who, .msg.in .who, .msg.answer .who { box-shadow: 0 1px 0 var(--line); }
.msg.wf .who { margin-bottom: 8px; padding: 7px 16px 5px 2px; border-radius: 0; text-align: right; background: var(--bg); box-shadow: 0 1px 0 var(--line); }
.who .ttl { font-size: var(--text-name); font-weight: 600; color: var(--ink); white-space: nowrap; }
.who .meta { min-width: 0; }
.who .meta.to { font-weight: 500; color: var(--ink); }
.who .role { flex: none; padding: 1px 6px; border-radius: 4px; font-size: var(--text-label); font-weight: 700; letter-spacing: .3px; white-space: nowrap; }
.who .role.ans { color: var(--emerald-700); background: var(--emerald-100); }
.who .role.old { color: var(--muted); background: var(--soft); }
.who .when { margin-left: auto; padding-left: 8px; font-size: var(--text-note); font-weight: 500; color: var(--faint); font-variant-numeric: tabular-nums; white-space: nowrap; }
@container (max-width: 620px) {
  .who { flex-wrap: wrap; row-gap: 0; }
  .msg.wf .who { row-gap: 8px; }
  .who .ttl { min-width: 0; white-space: normal; overflow-wrap: anywhere; }
  .who .meta { flex-basis: 100%; order: 9; padding-left: 0; }
}
.body { max-width: var(--measure); padding: 12px 16px 14px; }
.bub .body { font-size: var(--text-read); line-height: 1.8; }
.msg.wf .body { max-width: none; padding: 0; }
.msg.wf .body > div { display: flex; flex-direction: column; gap: 8px; }
.msg.answer .body { max-width: none; }
.msg.answer:has(.role.old) .body { color: var(--muted); }
/* 送った文の塊。値の記号の塊（ref）は、記号の札を右に浮かせ、ほかのステップから入れた形のある値（data）は琥珀にする */
.msg.wf .part { padding: 12px 16px; border-radius: 10px; background: var(--sent); }
.msg.wf .part.data { background: var(--data); }
.ph { float: right; margin: 0 0 4px 12px; padding: 1px 7px; border-radius: 4px; font: 500 var(--text-note)/1.6 var(--ui); color: var(--indigo-800); background: var(--indigo-100); }
.data > .ph { font-family: var(--mono-short); color: var(--amber-800); background: var(--amber-100); }

/* 下の帯: 操作、時間の線、時計 */
footer { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 14px; align-items: center; padding: 9px 20px 11px; background: var(--paper); border-top: 1px solid var(--line); }
.ctl { display: flex; gap: 6px; align-items: center; }
button.b { padding: 5px 10px; border: 1px solid var(--line); border-radius: 8px; font: inherit; font-size: var(--text-ui); font-weight: 700; white-space: nowrap; color: var(--ink); background: var(--paper); cursor: pointer; }
button.b:hover { background: var(--soft); }
button.b.on { color: var(--indigo-700); background: var(--indigo-50); border-color: var(--indigo-200); }
button.b.paused { color: var(--amber-800); background: var(--paper); border-color: var(--amber-300); }
button.b.paused::before { content: ""; display: inline-block; width: 6px; height: 6px; margin-right: 6px; border-radius: 50%; vertical-align: 1px; background: var(--amber-500); }
button.b:disabled { opacity: .4; cursor: default; }
#play { width: 84px; color: var(--paper); background: var(--accent); border-color: var(--accent); }
#clock { min-width: 92px; font-size: var(--text-ui); text-align: right; color: var(--muted); font-variant-numeric: tabular-nums; }
#lanes { position: relative; height: 46px; overflow: hidden; border: 1px solid var(--line); border-radius: 8px; background: var(--bg); cursor: pointer; }
#lanes .bar { position: absolute; height: 3px; border-radius: 2px; background: var(--faint); }
#lanes .bar.sel { height: 4px; background: var(--accent); }
/* 縮めた間の札。帯の右の方の札は、ページの中のスクリプトが、点線と字を左に向ける */
#lanes .gap { position: absolute; top: 0; bottom: 0; padding: 1px 0 0 3px; border-left: 1px dashed var(--slate-300); font-size: var(--text-micro); white-space: nowrap; color: var(--faint); pointer-events: none; }
#past { position: absolute; top: 0; bottom: 0; left: 0; background: rgba(var(--accent-rgb), .07); }
#headline { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--accent); box-shadow: 0 0 6px rgba(var(--accent-rgb), .6); }
@media (max-width: 760px) {
  footer { grid-template-columns: auto minmax(0, 1fr); row-gap: 8px; }
  footer #lanes { grid-column: 1 / -1; grid-row: 1; }
  footer > .ctl:last-child { justify-self: end; }
}

/* 左の欄: 上に図、下にステップの一覧 */
#left { display: grid; grid-template-rows: auto minmax(0, 1fr); min-width: 0; min-height: 0; }
#stage { position: relative; overflow: hidden; min-width: 0; cursor: grab; border-bottom: 1px solid var(--line); }
#stage.drag { cursor: grabbing; }
#world { position: absolute; left: 0; top: 0; transform-origin: 0 0; will-change: transform; }
#world svg { display: block; }
/* 箱に重ねる物: 待っている間の覆い、状態の縁、右上の札、押せる所 */
.veil { fill: var(--bg); opacity: .62; transition: opacity .6s; pointer-events: none; }
.veil.off { opacity: 0; }
.glow { fill: none; stroke: var(--accent); stroke-width: 3; vector-effect: non-scaling-stroke; opacity: 0; pointer-events: none; transition: opacity .3s; }
.glow.run { opacity: 1; animation: pulse 1.6s ease-in-out infinite; }
.glow.done { opacity: .9; stroke: var(--ok); stroke-width: 2; }
.glow.fail { opacity: 1; stroke: var(--red-600); }
.glow.skip { opacity: .7; stroke: var(--faint); stroke-dasharray: 4 4; stroke-width: 2; }
.glow.sel, .glow.hot { opacity: 1; stroke-width: 5; }
@keyframes pulse { 50% { stroke-opacity: .3; } }
.hit { fill: transparent; cursor: pointer; }
.pill rect { fill: var(--paper); stroke: var(--line); }
.pill text { font-size: var(--text-ui); font-weight: 700; fill: var(--muted); }
.pill.wait { display: none; }
.pill.wait.got { display: inline; }
.pill.run rect { fill: var(--indigo-50); stroke: var(--indigo-200); }
.pill.run text { fill: var(--indigo-700); }
.pill.done rect { fill: var(--emerald-50); stroke: var(--emerald-200); }
.pill.done text { fill: var(--emerald-700); }
.pill.fail rect { fill: var(--red-100); stroke: var(--red-300); }
.pill.fail text { fill: var(--red-700); }
.pill.skip text { fill: var(--faint); }
/* 出力が線を渡る札。字の大きさは、ページの中のスクリプトが倍率で割って決める */
.chip { position: absolute; transform: translate(-50%, -50%); padding: .25em .8em; border-radius: 999px; font-weight: 700; white-space: nowrap; color: var(--paper); background: var(--ok); box-shadow: 0 4px 12px rgba(var(--ok-rgb), .4); pointer-events: none; }
/* 縮めた図（far）: カードの中身を隠し、線と名前の札を見せる。札は、広い箱では箱の大きさ（fill）、狭い箱では箱の真ん中に置く */
#stage.far svg * { visibility: hidden; }
#stage.far svg .edge { visibility: visible; }
.ntag { position: absolute; transform: translate(-50%, -50%); display: none; align-items: center; justify-content: center; gap: 5px; padding: 3px 8px; border-radius: 8px; font: 600 var(--text-small)/1.2 var(--ui); color: var(--ink); text-align: center; white-space: nowrap; background: var(--paper); box-shadow: 0 1px 3px rgba(var(--shade), .10), 0 0 0 1px rgba(var(--shade), .06); cursor: pointer; }
#stage.far .ntag { display: flex; }
.ntag.fill { transform: none; flex-direction: column; gap: 1px; padding: 2px; white-space: normal; }
.ntag.wait, .ntag.skip { color: var(--muted); background: var(--bg); }
.ntag.sel { outline: 1.5px solid var(--indigo-500); }
/* 失敗した箱の札は、試作のまま 10px 下げる（試作では、記録の失敗の行の決まりが、同じ名前の札にも当たっていた） */
.ntag.fail { margin-top: 10px; overflow-wrap: anywhere; }
.ntag::before { content: ""; flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--slate-300); }
.ntag.fill::before { position: absolute; top: 6px; left: 6px; }
.ntag.done::before { background: var(--emerald-500); }
.ntag.run::before { background: var(--indigo-500); }
.ntag.fail::before { background: var(--red-500); }
.ntag b { min-width: 0; font-weight: 600; overflow-wrap: normal; }
.ntag small { font: 600 var(--text-tiny)/1 var(--ui); color: var(--muted); font-variant-numeric: tabular-nums; }
.ntag:not(.fill) small { display: none; }
.ntag.run small { color: var(--indigo-700); }
/* 点だけの図（dots）: 札を点にし、選んだ箱の名前だけを、ほかの点にかからない向き（side、lside、under。無ければ上）に出す */
#stage.dots .ntag { width: 12px; height: 12px; min-width: 0; padding: 0; border-radius: 50%; background: var(--paper); }
#stage.dots .ntag b { display: none; }
#stage.dots .ntag.sel { z-index: 3; }
#stage.dots .ntag.sel b { display: block; position: absolute; left: 50%; top: -19px; transform: translateX(-50%); padding: 0 3px; border-radius: 3px; font-size: var(--text-note); white-space: nowrap; color: var(--ink); background: rgba(var(--paper-rgb), .9); }
#stage.dots .ntag.sel.side b { left: 14px; top: 50%; transform: translateY(-50%); }
#stage.dots .ntag.sel.lside b { left: auto; right: 14px; top: 50%; transform: translateY(-50%); }
#stage.dots .ntag.sel.under b { top: 14px; }
`;
