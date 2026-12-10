// 実行の再生のページの CSS。HTML の style に入る。
// 中身は、オーナーが選んだデザイナーの試作の CSS をそのまま写した物（後の行が前の行を上書きする所も、試作のまま）。見た目を変えるときは、試作の見た目を基準にする。
// 試作から足したのは、末尾の、見る側の既定の色に任せない 2 行だけ（試作の壊れていた所の直し。訳は、その行の上）。
// CSS のファイルにしない訳は、流れの図の CSS（engine/figure/style.ts の頭）と同じ: engine/ のコードは TypeScript だけにする決まり（検査 code-is-typescript）。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。

// 色は全部ページの側で決め、見る側の既定に任せない。VS Code のビューアは、暗いテーマのとき、ページの前に暗い画面の色（字、code、a、blockquote、kbd）を足し、地を透明にするので、
// 配色を明るい物と宣言し（ボタン、スクロールバーなどの既定の色）、根の地と字を決め、ビューアが色を足す要素は、親の字の色を継いで地を持たない形に戻す（地の要る物は、上の決まりが地を持つ）。
const OWN_COLORS = `
html { color-scheme: light; color: var(--ink); background: var(--bg); }
a, code, kbd, blockquote { color: inherit; background: none; }`;

export const STYLE = `
:root { --ink:#0f172a; --body:#334155; --muted:#64748b; --faint:#94a3b8; --line:#e2e8f0; --soft:#f1f5f9; --bg:#f8fafc; --accent:#4f46e5; --ok:#059669; --warn:#b45309; }
* { box-sizing: border-box; }
html, body { margin: 0; overflow: hidden; }
body { font-family: Inter, "Noto Sans JP", "Hiragino Sans", system-ui, sans-serif; color: var(--ink); background: var(--bg); }
/* The VS Code viewer wraps the body content in its own div, so this frame owns the viewport size itself. */
#app { position: fixed; inset: 0; display: grid; grid-template-rows: auto auto minmax(0, 1fr) auto; grid-template-columns: minmax(0, 1fr); overflow: hidden; }
header { display: flex; align-items: baseline; gap: 14px; padding: 10px 20px; background: #fff; border-bottom: 1px solid var(--line); }
header .tag { font-size: 10.5px; font-weight: 700; letter-spacing: 2.5px; color: var(--accent); }
header h1 { font-size: 18px; margin: 0; letter-spacing: -0.3px; }
header .meta { margin-left: auto; font-size: 12px; color: var(--muted); display: flex; gap: 16px; font-variant-numeric: tabular-nums; white-space: nowrap; }
header .meta b { color: var(--ink); } header .meta b.bad { color: #b91c1c; } #failure { grid-column: 1; background: #fef2f2; color: #b91c1c; font-size: 12px; padding: 5px 20px; border-bottom: 1px solid #fecaca; } #failure:empty { padding: 0; border: 0; }
#main { display: grid; grid-template-columns: minmax(0, 1fr) clamp(440px, 58vw, 1000px); min-height: 0; }
/* The node list sits under the map, so the conversation gets the full height of its column. */
#left { display: grid; grid-template-rows: minmax(0, 1fr) auto; min-width: 0; min-height: 0; }
/* Left: the flow figure as a map. Nothing is drawn on top of it except state. */
#stage { position: relative; overflow: hidden; cursor: grab; min-width: 0; }
#stage.drag { cursor: grabbing; }
#world { position: absolute; left: 0; top: 0; transform-origin: 0 0; will-change: transform; }
#world svg { display: block; }
.veil { fill: #f8fafc; opacity: .62; transition: opacity .6s; pointer-events: none; } .veil.off { opacity: 0; }
.glow { fill: none; stroke: var(--accent); stroke-width: 3; vector-effect: non-scaling-stroke; opacity: 0; pointer-events: none; transition: opacity .3s; }
.glow.run { opacity: 1; animation: pulse 1.6s ease-in-out infinite; } .glow.done { opacity: .9; stroke: var(--ok); stroke-width: 2; } .glow.fail { opacity: 1; stroke: #dc2626; } .glow.skip { opacity: .7; stroke: var(--faint); stroke-dasharray: 4 4; stroke-width: 2; }
.glow.sel { opacity: 1; stroke-width: 5; } .glow.hot { opacity: 1; stroke-width: 5; }
@keyframes pulse { 50% { stroke-opacity: .3; } }
.hit { fill: transparent; cursor: pointer; }
.pill rect { fill: #fff; stroke: var(--line); } .pill text { font-size: 12px; font-weight: 700; fill: var(--muted); }
.pill.wait { display: none; } .pill.wait.got { display: inline; }
.pill.run rect { fill: #eef2ff; stroke: #c7d2fe; } .pill.run text { fill: #4338ca; }
.pill.done rect { fill: #ecfdf5; stroke: #a7f3d0; } .pill.done text { fill: #047857; } .pill.fail rect { fill: #fee2e2; stroke: #fca5a5; } .pill.fail text { fill: #b91c1c; } .pill.skip text { fill: var(--faint); }
.chip { position: absolute; transform: translate(-50%, -50%); background: var(--ok); color: #fff; font-weight: 700; border-radius: 999px; padding: .25em .8em; white-space: nowrap; pointer-events: none; box-shadow: 0 4px 12px rgba(5,150,105,.4); }
/* Right: one step's conversation, in full. */
#side { display: grid; grid-template-rows: auto auto minmax(0, 1fr); min-height: 0; background: #fff; border-left: 1px solid var(--line); }
#roster { padding: 6px 8px; border-top: 1px solid var(--line); background: #fff; }
.row { display: grid; grid-template-columns: 10px 118px minmax(0, 1fr) auto; gap: 8px; align-items: center; padding: 1px 8px; border-radius: 7px; cursor: pointer; font-size: 12px; }
.row:hover { background: var(--soft); } .row.sel { background: #eef2ff; box-shadow: inset 0 0 0 1.5px var(--accent); }
.row .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--line); } .row.run .dot { background: var(--accent); animation: pulse2 1.2s infinite; } .row.done .dot { background: var(--ok); } .row.fail .dot { background: #dc2626; } .row.skip .nm { color: var(--faint); text-decoration: line-through; } .row.exec .nm { font-weight: 500; }
@keyframes pulse2 { 50% { opacity: .35; } }
.row .nm { font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .row.wait .nm { color: var(--faint); }
.row .last { color: var(--muted); white-space: nowrap; font-size: 11.5px; }
.row .st { color: var(--muted); font-size: 11px; font-variant-numeric: tabular-nums; }
#thead { display: flex; align-items: center; gap: 10px; padding: 9px 14px; border-bottom: 1px solid var(--line); }
#thead b { font-size: 15px; } #tState { font-size: 12px; font-weight: 700; color: var(--muted); font-variant-numeric: tabular-nums; }
#thead .sp { margin-left: auto; }
#jump { display: flex; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: thin; gap: 4px; padding: 6px 22px; border-bottom: 1px solid var(--line); background: var(--bg); } #jump:empty { display: none; }
#jump button { flex: none; white-space: nowrap; font: inherit; font-size: 11px; font-weight: 700; border: 1px solid var(--line); background: #fff; color: var(--body); border-radius: 999px; padding: 1px 9px; cursor: pointer; border-left: 3px solid var(--c, var(--line)); } #jump button:hover { background: var(--soft); }
#thread { overflow-y: auto; padding: 0 22px 80px; display: flex; flex-direction: column; gap: 0; min-height: 0; }
/* A chat: what the workflow sent sits on the right, what the AI said and did sits on the left. */
.msg { align-self: flex-start; width: min(90%, 860px); font-size: 14px; line-height: 1.75; margin-top: 20px; } .msg.sub { margin-left: 24px; width: min(calc(90% - 24px), 836px); }
.msg.wf { align-self: flex-end; } .msg.wf .who { text-align: right; color: var(--accent); } .msg.wf .note { text-align: right; }
.who .role { display: inline-block; font-size: 10px; font-weight: 800; letter-spacing: .6px; border-radius: 5px; padding: 0 6px; margin-right: 6px; vertical-align: 1px; background: var(--ink); color: #fff; } .msg.wf .who .role { background: var(--accent); margin: 0 0 0 6px; }
.msg.new { animation: rise .35s ease both; }
@keyframes rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
.who { font-size: 12px; font-weight: 700; color: var(--muted); padding: 6px 2px 5px; letter-spacing: .2px; position: sticky; top: 0; background: #fff; z-index: 2; } .who .num { color: var(--c); }
.bub { padding: 12px 16px; border-radius: 12px; overflow-wrap: anywhere; }
.md { white-space: pre-wrap; } .md .h { font-weight: 800; color: var(--ink); } .md code { font-family: ui-monospace, monospace; font-size: .92em; background: rgba(15,23,42,.06); border-radius: 4px; padding: 0 3px; }
.md pre { margin: 4px 0; padding: 8px 10px; background: #0f172a; color: #e2e8f0; border-radius: 8px; font: 11.5px/1.5 ui-monospace, monospace; white-space: pre-wrap; overflow-wrap: anywhere; } .md pre .add { color: #86efac; } .md pre .del { color: #fca5a5; } .md .tbl { display: block; font: 11.5px/1.5 ui-monospace, monospace; white-space: pre; overflow-x: auto; }
.msg.me .bub { background: #fff; border: 1px solid var(--line); border-radius: 4px 14px 14px 14px; box-shadow: 0 1px 2px rgba(15,23,42,.05); }
.msg.out .bub { background: #fff; border: 1px solid var(--line); border-left: 3px solid var(--c, #a5b4fc); border-radius: 4px 12px 12px 4px; color: var(--body); }
.msg.in .bub { background: color-mix(in srgb, var(--c, #a5b4fc) 7%, #fff); border: 1px solid var(--line); border-left: 3px solid var(--c, #a5b4fc); border-radius: 4px 12px 12px 4px; }
/* The fixed brief is shown in full but quiet, so the first thing the eye lands on is what the AI said. */
  .msg.quiet .bub { background: #eef2ff; border: 0; color: var(--body); font-size: 13px; line-height: 1.7; border-radius: 14px 4px 14px 14px; } 
.msg.input .bub { background: #eef2ff; border: 0; border-radius: 14px 4px 14px 14px; }
.msg.answer .bub { background: #fff; border: 2px solid var(--ink); border-radius: 4px 14px 14px 14px; }
.part { margin: 0; } .part.ref { margin: 12px 0 0; padding: 0; } .ph .src { font-family: ui-monospace, monospace; font-weight: 600; } .note { font-size: 11px; color: var(--muted); margin: 3px 4px 0; } .part > .ph { font-size: 11.5px; font-weight: 800; color: var(--accent); letter-spacing: .4px; padding: 3px 0; position: sticky; top: 30px; background: #eef2ff; z-index: 1; }
/* Structured values (answers and inputs): rendered generically, nothing dropped. */
.obj { min-width: 0; } .obj > .t { font-size: 14px; font-weight: 700; color: var(--ink); line-height: 1.5; margin-bottom: 4px; } .obj > .t .md { display: inline; }
.chips { display: flex; flex-wrap: wrap; gap: 4px; margin: 2px 0 4px; } .chip2 { font-size: 11.5px; background: var(--soft); border-radius: 6px; padding: 0 7px; color: var(--body); } .chip2 b { color: var(--muted); font-weight: 700; margin-right: 4px; font-size: 10.5px; }
.f { margin-top: 5px; } .f > .k { font-size: 10.5px; font-weight: 800; color: var(--muted); letter-spacing: .3px; } .f > .k.sec { color: var(--accent); margin-top: 8px; }
.code { font: 11.5px/1.5 ui-monospace, monospace; background: rgba(15,23,42,.05); border-radius: 6px; padding: 3px 7px; white-space: pre-wrap; overflow-wrap: anywhere; }
.cards { display: flex; flex-direction: column; gap: 6px; margin-top: 3px; } .card { background: #fff; border: 1px solid var(--line); border-left: 3px solid var(--faint); border-radius: 8px; padding: 7px 10px; } .card .card { border-width: 0 0 0 3px; border-radius: 0; padding: 4px 0 4px 10px; }
.card.l-must { border-left-color: #dc2626; } .card.l-sugg { border-left-color: var(--accent); } .card.l-pref { border-left-color: var(--faint); } .card.pick { background: #f0fdf4; border-left-color: var(--ok); }
.badge { display: inline-block; font-size: 10.5px; font-weight: 800; border-radius: 999px; padding: 0 8px; margin-right: 6px; background: var(--soft); color: var(--body); vertical-align: 2px; } .badge.l-must { background: #fee2e2; color: #b91c1c; } .badge.l-sugg { background: #e0e7ff; color: #3730a3; } .badge.ok { background: #d1fae5; color: #047857; }
.n { float: left; font-size: 10.5px; font-weight: 800; color: var(--faint); margin-right: 6px; line-height: 21px; } ul.sl, ol.sl { margin: 0; padding-left: 20px; } .sl li { margin: 2px 0; } .empty { color: var(--muted); font-style: italic; }
.tools { align-self: stretch; margin-top: 10px; font: 11.5px/1.55 ui-monospace, monospace; color: var(--muted); background: var(--soft); border-radius: 10px; padding: 6px 12px; overflow-wrap: anywhere; }
.tools .by { color: var(--c); font-weight: 700; font-family: inherit; } .tools .tn { color: var(--body); font-weight: 700; } .tools div { padding-left: 1.2em; text-indent: -1.2em; }
.lull { align-self: center; margin-top: 10px; font-size: 12px; color: var(--muted); background: var(--bg); border: 1px solid var(--line); border-radius: 999px; padding: 3px 14px; font-variant-numeric: tabular-nums; } .lull.live { color: var(--accent); border-color: #c7d2fe; }
.round { align-self: stretch; margin-top: 14px; font-size: 11px; font-weight: 800; letter-spacing: 1px; color: var(--muted); border-top: 2px solid var(--line); padding-top: 4px; text-transform: uppercase; } .err { align-self: stretch; margin-top: 10px; font: 12px/1.5 ui-monospace, monospace; white-space: pre-wrap; color: #b91c1c; background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 6px 10px; overflow-wrap: anywhere; }
.fail { align-self: stretch; margin-top: 10px; font-size: 12px; color: var(--warn); background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 5px 10px; overflow-wrap: anywhere; }
.hint { color: var(--faint); font-size: 12.5px; text-align: center; margin-top: 30px; }
footer { background: #fff; border-top: 1px solid var(--line); padding: 9px 20px 11px; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 14px; align-items: center; }
button.b { font: inherit; font-size: 12px; font-weight: 700; border: 1px solid var(--line); background: #fff; color: var(--ink); border-radius: 8px; padding: 5px 10px; cursor: pointer; white-space: nowrap; }
button.b:hover { background: var(--soft); } button.b.on { background: var(--ink); color: #fff; border-color: var(--ink); }
#play { width: 84px; background: var(--accent) !important; color: #fff !important; border-color: var(--accent) !important; }
.ctl { display: flex; gap: 6px; align-items: center; }
#clock { font-size: 12px; font-variant-numeric: tabular-nums; color: var(--muted); min-width: 92px; text-align: right; }
#lanes { position: relative; height: 46px; cursor: pointer; border-radius: 8px; background: var(--bg); border: 1px solid var(--line); overflow: hidden; }
#lanes .bar { position: absolute; height: 3px; border-radius: 2px; background: var(--faint); } #lanes .bar.sel { background: var(--accent); height: 4px; }
#lanes .gap { position: absolute; top: 0; bottom: 0; border-left: 1px dashed #cbd5e1; font-size: 9.5px; color: var(--faint); padding: 1px 0 0 3px; white-space: nowrap; pointer-events: none; }
#past { position: absolute; top: 0; bottom: 0; left: 0; background: rgba(79,70,229,.07); }
#headline { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--accent); box-shadow: 0 0 6px rgba(79,70,229,.6); }

/* ---- v7: one visual grammar, taken from the flow figure: white cards on a pale canvas, hairlines, tinted tags, one accent. ---- */
#side { background: var(--bg); } #thead { background: #fff; }
#thread { padding: 0 24px 80px; }
.msg { width: min(84%, 780px); margin-top: 22px; font-size: 14px; line-height: 1.7; } .msg.sub { margin-left: 28px; width: min(calc(84% - 28px), 752px); }
.msg.wf { align-self: flex-end; }
.who { display: flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 600; color: var(--body); padding: 8px 2px 6px; background: var(--bg); } .msg.wf .who { justify-content: flex-end; color: var(--body); }
.who .when { margin-left: auto; font-weight: 500; font-size: 11px; color: var(--faint); font-variant-numeric: tabular-nums; } .msg.wf .who .when { margin-left: 0; order: -1; margin-right: auto; }
.who .role, .msg.wf .who .role { margin: 0; font-size: 10.5px; font-weight: 700; letter-spacing: .3px; border-radius: 4px; padding: 1px 6px; background: #ede9fe; color: #5b21b6; } .msg.wf .who .role { background: #e0e7ff; color: #3730a3; } .who .role.ans { background: #d1fae5; color: #047857; } .who .role.old { background: var(--soft); color: var(--muted); }
.who .role.sa { background: color-mix(in srgb, var(--c) 14%, #fff); color: color-mix(in srgb, var(--c) 80%, #000); } .who .role.sa.to { background: #fff; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 45%, #fff); }
.disc { display: inline-flex; align-items: center; justify-content: center; width: 17px; height: 17px; border-radius: 50%; background: var(--c); color: #fff; font: 700 10.5px/1 system-ui, sans-serif; flex: none; } .who .num { color: #fff; }
.bub, .msg.me .bub, .msg.out .bub, .msg.in .bub, .msg.quiet .bub, .msg.input .bub, .msg.answer .bub { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; box-shadow: 0 1px 2px rgba(15,23,42,.05); color: var(--ink); font-size: 14px; line-height: 1.7; }
.msg.sub .bub { border-left: 2px solid var(--c); border-radius: 4px 12px 12px 4px; } .msg.in .bub { background: color-mix(in srgb, var(--c) 4%, #fff); }
.msg.answer .bub { border-color: #c7d2fe; box-shadow: 0 4px 16px rgba(15,23,42,.08); }
.msg.quiet .bub, .msg.input .bub { color: var(--body); }
.note { text-align: right; }
/* Text: headings, paragraph gaps and lists get their own rhythm; nothing is removed. */
.md .h { display: block; font-size: 15px; font-weight: 700; color: var(--ink); margin: 18px 0 6px; } .md > .h:first-child, .part > .md > .h:first-child { margin-top: 0; } .md .gap { display: block; height: 8px; } .md .li { display: block; padding-left: 1.1em; text-indent: -1.1em; margin: 2px 0; } .md b { font-weight: 700; }
.md code { font-size: .9em; background: var(--soft); border-radius: 4px; padding: 1px 4px; }
.md pre { background: var(--soft); color: var(--ink); border-radius: 8px; padding: 10px 12px; font: 12.5px/1.6 ui-monospace, monospace; margin: 8px 0; } .md pre .add { color: #047857; } .md pre .del { color: #b91c1c; } .md .tbl { font: 12.5px/1.6 ui-monospace, monospace; }
/* What a reference in the prompt was filled with: a softly tinted block with its source as a tag, as in the figure's dialog. */
.part.ref { background: #f8f9ff; border-radius: 8px; padding: 10px 12px; margin: 10px 0 0; } .part > .ph { position: static; float: right; margin: 0 0 4px 12px; padding: 1px 7px; border-radius: 4px; background: #e0e7ff; color: #3730a3; font-size: 11px; font-weight: 600; letter-spacing: 0; } .ph .src { font-weight: 600; }
/* Structured values: label beside value, hairlines between entries instead of boxes in boxes. */
.f { display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: 2px 12px; margin-top: 8px; align-items: baseline; } .f > .k { font-size: 11px; font-weight: 600; color: var(--muted); letter-spacing: 0; } .f.nest { display: block; margin-top: 14px; } .f > .k.sec { color: var(--muted); margin: 0 0 4px; font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .5px; }
.code { background: var(--soft); border-radius: 6px; padding: 3px 8px; font: 12.5px/1.6 ui-monospace, monospace; color: var(--ink); }
.cards { gap: 0; margin-top: 2px; } .card, .card .card { background: none; border: 0; border-top: 1px solid var(--line); border-radius: 0; padding: 14px 0 14px 30px; position: relative; } .cards > .card:first-child { border-top: 0; padding-top: 6px; } .card.pick { background: #f0fdf4; }
.n { float: none; position: absolute; left: 0; top: 16px; font: 600 11.5px/1.5 system-ui, sans-serif; font-variant-numeric: tabular-nums; color: var(--faint); margin: 0; } .cards > .card:first-child > .n { top: 8px; }
.obj > .t { font-size: 14.5px; font-weight: 650; line-height: 1.55; margin-bottom: 2px; } .badge { font-weight: 700; border-radius: 4px; padding: 1px 6px; font-size: 10.5px; vertical-align: 1px; }
.chip2 { background: var(--soft); border-radius: 4px; padding: 1px 7px; font-size: 12px; } .chip2 b { font-weight: 600; }
/* Tool calls: a table inside the same card as everything else. */
.tools { align-self: flex-start; width: min(84%, 780px); margin-top: 10px; background: #fff; border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 1px 2px rgba(15,23,42,.05); padding: 6px 14px; font: 12.5px/1.6 ui-monospace, monospace; color: var(--body); }
.tools div { display: grid; grid-template-columns: 42px 20px 52px minmax(0, 1fr); gap: 8px; align-items: baseline; padding: 3px 0; text-indent: 0; border-top: 1px solid var(--soft); } .tools div:first-child { border-top: 0; }
.tools .at { color: var(--faint); font-size: 11px; font-variant-numeric: tabular-nums; } .tools .tn { color: var(--ink); font-weight: 600; } .tools .dir { color: var(--faint); } .tools .base { color: var(--ink); font-weight: 600; } .tools .arg { overflow-wrap: anywhere; }
.lull { background: #fff; }
/* Chrome */
.jumprow, #jump { flex-wrap: wrap; overflow: visible; padding: 8px 24px; background: #fff; } #jump button { border: 0; border-left: 0; background: var(--soft); border-radius: 4px; padding: 2px 8px; font-weight: 600; color: var(--body); display: inline-flex; align-items: center; gap: 5px; } #jump button::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: var(--c, var(--faint)); }
.row { padding: 4px 8px; grid-template-columns: 10px 118px minmax(0, 1fr) auto; } .row .last { overflow: hidden; text-overflow: ellipsis; } .row.sel { box-shadow: none; background: #eef2ff; }

/* ---- v8: one column, one turn anatomy. The header is the card's own top row; what the workflow sent is tinted blocks on the canvas, as in the figure's dialog. ---- */
#thread { padding: 0 28px 80px; }
.msg, .msg.sub, .msg.wf { align-self: flex-start; width: 100%; max-width: 800px; margin: 16px 0 0; font-size: 13.5px; line-height: 1.7; }
.bub, .msg.me .bub, .msg.out .bub, .msg.in .bub, .msg.quiet .bub, .msg.input .bub, .msg.answer .bub { padding: 0; font-size: 13.5px; line-height: 1.7; color: var(--body); border-radius: 12px; border: 1px solid var(--line); background: #fff; box-shadow: 0 1px 2px rgba(15,23,42,.05); }
.msg.sub .bub { border-left: 1px solid var(--line); border-radius: 12px; } .msg.in .bub { background: #fff; }
.body { padding: 12px 16px 14px; overflow-wrap: anywhere; }
.who, .msg.wf .who { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; justify-content: flex-start; gap: 8px; padding: 8px 16px; background: #fff; border-bottom: 1px solid var(--line); border-radius: 12px 12px 0 0; font-size: 12px; font-weight: 400; color: var(--muted); }
.who .ttl { font-size: 13px; font-weight: 600; color: var(--ink); white-space: nowrap; } .who .meta { font-size: 12px; font-weight: 400; color: var(--muted); min-width: 0; }
.who .when, .msg.wf .who .when { order: 0; margin: 0 0 0 auto; padding-left: 8px; white-space: nowrap; }
.who .role, .msg.wf .who .role { white-space: nowrap; flex: none; } .msg.wf .who .role { background: #eef2f6; color: #475569; }
.who .role.sa, .who .role.sa.to { background: #eef2f6; color: #475569; box-shadow: none; }
/* Sent by the workflow: no outer card. */
.msg.wf .bub, .msg.quiet .bub, .msg.input .bub { background: none; border: 0; box-shadow: none; }
.msg.wf .who { background: var(--bg); border-bottom: 0; border-radius: 0; padding: 8px 2px 6px; }
.msg.wf .body { padding: 0; display: block; } .msg.wf .body > div { display: flex; flex-direction: column; gap: 8px; }
.msg.wf .part, .msg.wf .part.ref { background: #f1f4ff; border-radius: 10px; padding: 12px 16px; margin: 0; } .msg.wf .part.ref { background: #eef2f6; }
.part > .ph { background: none; padding: 0; font: 500 11.5px/1.6 system-ui, sans-serif; color: #4f46e5; } .part.ref > .ph { color: #475569; } .ph .src { font-family: inherit; font-weight: 500; }
.note { font-size: 11px; color: var(--faint); text-align: left; margin: 4px 2px 0; }
/* Text */
.md .h { font-size: 14px; font-weight: 700; margin: 18px 0 4px; } .md .li { display: grid; grid-template-columns: 1.4em minmax(0, 1fr); padding: 0; text-indent: 0; margin: 2px 0; } .md .li .mk { color: var(--faint); font-variant-numeric: tabular-nums; }
.md code { font-size: .88em; margin: 0 2px; } .md pre, .md .tbl, .code, .tools { font-family: ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, "Noto Sans Mono", monospace; } .md pre { font-size: 12px; line-height: 1.55; }
/* Answer */
.msg.answer .bub { border-color: var(--line); box-shadow: 0 1px 2px rgba(15,23,42,.05); }
.obj > .t { font-size: 14px; font-weight: 600; color: var(--ink); line-height: 1.6; } .obj > .t .md b { font-weight: 600; }
.f > .k { font-weight: 500; } .f > .k.sec { font-size: 11px; font-weight: 600; letter-spacing: .4px; }
.code { display: inline-block; width: fit-content; max-width: 100%; font-size: 12px; line-height: 1.55; padding: 2px 8px; }
.chip2 b { font-weight: 500; }
/* Tool calls: log lines on the canvas, lighter than speech. */
.tools { width: 100%; max-width: 800px; margin-top: 6px; background: none; border: 0; box-shadow: none; padding: 0 16px; font-size: 12px; line-height: 1.5; }
.tools div { grid-template-columns: 44px 18px 48px minmax(0, 1fr); border-top: 0; padding: 2px 0; } .tools .tn { font-size: 11.5px; } .tools .dir { font-size: 11.5px; }
.lull { background: none; border: 0; align-self: flex-start; padding: 0 16px; margin-top: 8px; font-size: 11.5px; color: var(--faint); }
/* Jump list: quiet, grouped. */
.jumprow, #jump { display: block; padding: 6px 24px 8px; border-bottom: 1px solid var(--line); } #jump .grp { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 4px; margin-top: 2px; } #jump .gl { font-size: 10px; font-weight: 700; letter-spacing: .6px; text-transform: uppercase; color: var(--faint); width: 82px; flex: none; }
#jump button { background: none; font-size: 11.5px; font-weight: 500; color: var(--body); padding: 1px 6px; } #jump button:hover { background: var(--soft); }

/* ---- v9: a speaker gutter, the figure's colours back, the answer as the destination. ---- */
#thread { scroll-padding-top: 44px; }
.msg, .msg.sub, .msg.wf { display: grid; grid-template-columns: 36px minmax(0, 1fr); max-width: 840px; font-size: 14px; line-height: 1.8; }
.av { position: sticky; top: 8px; align-self: start; width: 24px; height: 24px; margin-top: 7px; border-radius: 7px; display: flex; align-items: center; justify-content: center; font: 700 10px/1 system-ui, sans-serif; color: #fff; }
.av.wfav { background: #4f46e5; } .av.aiav { background: #7c3aed; } .av.sav { background: var(--c); border-radius: 50%; font-size: 11px; }
.bub, .msg.me .bub, .msg.out .bub, .msg.in .bub, .msg.answer .bub { font-size: 14px; line-height: 1.8; }
.body { max-width: 720px; } .msg.answer .body { max-width: none; }
.who, .msg.wf .who { padding: 7px 16px; } .who .ttl { font-size: 13px; } .who .disc { width: 16px; height: 16px; font-size: 10px; }
.who .role.ans, .who .role.old { background: #d1fae5; color: #047857; } .who .role.old { background: var(--soft); color: var(--muted); }
.msg.sub .bub { border-left: 3px solid var(--c); border-radius: 4px 12px 12px 4px; } .msg.sub .who { border-radius: 2px 12px 0 0; }
/* Sent by the workflow: tinted by what it is, as in the figure's dialog. */
.msg.wf .who { padding: 7px 2px 5px; box-shadow: 0 6px 6px -6px var(--bg); }
.msg.wf.quiet .part, .msg.wf.quiet .part.ref { background: #f7f5ff; } .msg.wf.input .part, .msg.wf.input .part.ref { background: #f3faf7; }
.msg.quiet .part.ref > .ph { background: #ede9fe; color: #6d28d9; } .msg.input .part.ref > .ph { background: #d9f2e6; color: #047857; }
.msg.wf.quiet .part.ref.data, .msg.wf.input .part.ref.data { background: #fffaf0; } .msg.wf .part.ref.data > .ph { background: #fef3c7; color: #92400e; font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; font-size: 11px; }
.part > .ph { padding: 1px 7px; border-radius: 4px; font-size: 11px; }
/* Text */
.md .h { font-size: 15px; font-weight: 600; margin: 22px 0 6px; } .md .blank, .md .gap { height: 10px; }
.md code { margin: 0; padding: 1px 4px; background: rgba(15,23,42,.06); }
/* The answer is where the step ends: its header row is green. */
.msg.answer .bub { border-color: #a7f3d0; } .msg.answer .who { background: #ecfdf5; border-bottom-color: #a7f3d0; }
.msg.answer:has(.role.old) .bub { border-color: var(--line); } .msg.answer:has(.role.old) .who { background: #fff; border-bottom-color: var(--line); }
.obj > .t { font-weight: 500; font-size: 14px; } .f { grid-template-columns: 64px minmax(0, 1fr); } .f > .k.sec { text-transform: none; letter-spacing: 0; font-size: 11px; font-weight: 500; }
.card, .card .card { padding: 18px 0 18px 28px; } .card .card { padding: 10px 0 10px 24px; } .n { top: 20px; } .card .card > .n { top: 12px; }
.code { white-space: pre-wrap; }
/* Tool rows: whose, tool, argument, time. */
.tools { max-width: 840px; padding: 0; } .tools div { grid-template-columns: 36px 48px minmax(0, 1fr) auto; gap: 0 8px; }
.tools .disc { width: 18px; height: 18px; margin-left: 3px; font-size: 10px; } .tools .disc.ai { background: #c4b5fd; border-radius: 6px; font-size: 8.5px; width: 20px; margin-left: 2px; } .tools .base { white-space: nowrap; display: inline-block; } .tools .at { font-size: 11px; }
.lull { padding: 0 0 0 36px; }
/* Jump list: label column, entries hang beside it. */
#jump .grp { display: grid; grid-template-columns: 82px minmax(0, 1fr); align-items: baseline; margin-top: 3px; } #jump .gi { display: flex; flex-wrap: wrap; gap: 2px 10px; align-items: center; } #jump .gl { width: auto; }
#jump button { padding: 0 4px; border-radius: 4px; } #jump button::before { display: none; } #jump button.sm { color: var(--accent); font-size: 11px; padding: 0 3px; } #jump button.ans { background: #059669; color: #fff; font-weight: 600; padding: 1px 9px; border-radius: 999px; }
#jump .ent { display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; color: var(--body); } #jump .ent .disc { width: 15px; height: 15px; font-size: 9.5px; }

/* ---- v10 ---- */
#main { grid-template-columns: minmax(0, 1fr) clamp(440px, 64vw, 1100px); }
#left { grid-template-rows: auto minmax(0, 1fr); } #roster { overflow: auto; }
.ntag { display: none; position: absolute; transform: translate(-50%, -50%); font: 600 10.5px/1.25 system-ui, sans-serif; color: var(--ink); background: rgba(255,255,255,.94); border: 1px solid var(--line); border-radius: 6px; padding: 2px 5px; text-align: center; pointer-events: none; }
#stage.far .ntag { display: block; }
button.b.on { background: #eef2ff; color: #4338ca; border-color: #c7d2fe; }
/* one right edge, one time column */
.msg.wf .body { max-width: none; } .msg.wf .who { padding-right: 16px; } .tools .at { padding-right: 16px; } .part > .md, .part > .md + * { max-width: 720px; }
.okt { font-size: 11px; color: #047857; white-space: nowrap; }
.msg.wf + :not(.wf) { margin-top: 20px; padding-top: 18px; border-top: 1px solid var(--line); }
/* cards: flat, one radius; the ask is the AI's, the reply is the agent's */
.bub, .msg.me .bub, .msg.out .bub, .msg.in .bub, .msg.answer .bub { box-shadow: none; border-radius: 8px; } .who { border-radius: 8px 8px 0 0; }
.bub .md, .bub .body { font-size: 14px; line-height: 1.8; }
.msg.out.sub .bub { border-left: 1px solid var(--line); border-radius: 8px; } .msg.out.sub .who { background: #f5f3ff; border-radius: 8px 8px 0 0; } .who .meta.to { color: var(--ink); font-weight: 500; }
.msg.in.sub .bub { border-left: 3px solid var(--c); border-radius: 4px 8px 8px 4px; background: color-mix(in srgb, var(--c) 4%, #fff); } .msg.in.sub .who { background: color-mix(in srgb, var(--c) 4%, #fff); border-radius: 2px 8px 0 0; }
/* answer: the index is a real column; nested lists do not indent */
.card, .card .card, .cards > .card:first-child { display: grid; grid-template-columns: max-content minmax(0, 1fr); column-gap: 10px; align-items: baseline; padding-left: 0; }
.n, .card .card > .n, .cards > .card:first-child > .n { position: static; min-width: 3ch; text-align: right; font-variant-numeric: tabular-nums; }
.f > .k { font-size: 12px; color: #64748b; }
#jump button.old { background: none; color: #64748b; border: 1px solid #cbd5e1; border-radius: 999px; padding: 0 8px; font-size: 11px; }
.msg.answer:has(.role.old) .body { color: #64748b; }
/* tool rows: the speaker once per run */
.tools .disc.ai { background: #7c3aed; color: #fff; } .tools .tn { font-weight: 500; }
.tools .disc.rep { visibility: hidden; }

/* ---- v11 ---- */
.ntag { white-space: nowrap; } .ntag.fill { transform: none; white-space: normal; display: none; align-items: center; justify-content: center; padding: 2px; border-radius: 7px; background: #fff; font-size: 11px; } #stage.far .ntag.fill { display: flex; }
#stage { border-bottom: 1px solid var(--line); } #roster { border-top: 0; }
/* what the workflow sent: one indigo family; green is only the answer */
.msg.wf.quiet .part, .msg.wf.quiet .part.ref, .msg.wf.input .part, .msg.wf.input .part.ref { background: #f4f6ff; }
.msg.quiet .part.ref > .ph, .msg.input .part.ref > .ph { background: #e0e7ff; color: #3730a3; }
.msg.wf .who { background: var(--bg); border-bottom: 1px solid var(--line); margin-bottom: 8px; box-shadow: none; }
.who .meta { font-size: 12px; }
/* tool rows: every row shows whose it is; repeats are quieter */
.tools .disc.rep { visibility: visible; opacity: .4; }
/* jump list: chips */
#jump button { font-size: 11px; padding: 2px 7px; border-radius: 5px; background: #eef2ff; color: #3730a3; } #jump button.ans { background: #059669; color: #fff; border-radius: 999px; } #jump button.old { background: none; }
#jump .ent { background: color-mix(in srgb, var(--ec, #94a3b8) 10%, #fff); border-radius: 5px; padding: 1px 6px 1px 4px; gap: 5px; } #jump .ent button.sm { background: none; padding: 0 2px; color: var(--accent); }
.card, .card .card, .cards > .card:first-child { grid-template-columns: minmax(3ch, max-content) minmax(0, 1fr); }

/* ---- v12 ---- */
/* map at small scale: name boxes only, the figure's edges behind them */
#stage.far svg * { visibility: hidden; } #stage.far svg .edge, #stage.far svg .edge * { visibility: visible; }
.ntag, .ntag.fill { pointer-events: auto; cursor: pointer; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 1px; padding: 3px 8px; background: #fff; border: 1.5px solid #cbd5e1; border-radius: 8px; box-shadow: 0 1px 3px rgba(15,23,42,.08); font: 600 11.5px/1.2 system-ui, sans-serif; color: var(--ink); text-align: center; white-space: nowrap; box-sizing: border-box; }
.ntag.fill { white-space: normal; padding: 2px; } #stage.far .ntag, #stage.far .ntag.fill { display: flex; }
.ntag small { font: 600 10px/1 system-ui, sans-serif; color: var(--muted); font-variant-numeric: tabular-nums; } .ntag small:empty, .ntag:not(.fill) small { display: none; }
.ntag.done { border-color: #6ee7b7; } .ntag.run { border-color: #6366f1; } .ntag.run small { color: #4338ca; } .ntag.fail { border-color: #f87171; } .ntag.wait, .ntag.skip { border-style: dashed; color: var(--muted); }
.ntag.sel { outline: 2px solid #6366f1; outline-offset: 1px; }
/* step list: nothing is cut */
.row { align-items: baseline; } .row .last { overflow: visible; text-overflow: clip; white-space: normal; } .row:focus-visible { outline: 2px solid #6366f1; }
/* indigo is the workflow; the AI is neutral; sub-agents keep colour on the disc only */
.av.aiav { background: #334155; } .tools .disc.ai { background: #334155; }
.msg.out.sub .who, .msg.out .who { background: #f1f5f9; }
.msg.in.sub .bub { border-left: 1px solid var(--line); border-radius: 8px; background: #fff; } .msg.in.sub .who { background: #fff; border-radius: 8px 8px 0 0; }
#jump .ent { background: #f1f5f9; } #jump button { border-radius: 4px; } #jump button.amb { background: #fef3c7; color: #92400e; font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; }
#jump button.here, #jump .ent button.here { box-shadow: 0 0 0 1.5px #6366f1; }
/* tool rows: a disc where the speaker changes, a rail for the rest */
.tools .disc.rep, .tools .disc.ai.rep { visibility: visible; opacity: .45; width: 2px; height: 18px; border-radius: 1px; font-size: 0; margin-left: 11px; }
.tools .at { font: 11px/1.6 system-ui, sans-serif; font-variant-numeric: tabular-nums; }
.msg.wf + :not(.wf) { border-radius: 0; }
/* findings: the index is the anchor; the statement is ink, the rest is body */
.n, .card .card > .n, .cards > .card:first-child > .n { font-size: 12px; font-weight: 700; color: #334155; } .obj > .t { color: #0f172a; } .f > .v, .f > .md { color: #475569; }
.card, .card .card { padding-top: 20px; padding-bottom: 20px; }
/* reading aids */
#side { position: relative; } .newer { position: absolute; right: 28px; bottom: 16px; z-index: 5; border: 0; border-radius: 999px; padding: 6px 14px; background: #4f46e5; color: #fff; font: 600 12px/1 system-ui, sans-serif; cursor: pointer; box-shadow: 0 4px 12px rgba(15,23,42,.18); } .newer[hidden] { display: none; }
@keyframes flash { from { background: #eef2ff; } to { background: transparent; } } .msg.flash { animation: flash 1.2s ease-out; border-radius: 8px; }

/* ---- v13 ---- */
.who { box-shadow: 0 1px 0 var(--line), 0 6px 6px -6px rgba(15,23,42,.14); }
.tools > div { padding-top: 1px; padding-bottom: 1px; } .tools .disc.rep, .tools .disc.ai.rep { opacity: 1; height: calc(100% + 4px); min-height: 22px; margin-top: -2px; margin-bottom: -2px; align-self: stretch; border-radius: 0; }

/* ---- v14 ---- */
button.b:disabled { opacity: .4; cursor: default; }
.hint .linkish { border: 0; background: none; color: var(--accent); font: inherit; font-weight: 600; cursor: pointer; padding: 0; }
#jump button.ans.here { box-shadow: none; text-decoration: underline; text-underline-offset: 3px; }

/* ---- v15 ---- */
/* one chip: tinted fill, 4px, no outline; colour only as a dot; "here" is a filled state */
#jump button, #jump button.ans, #jump button.old, #jump button.amb, #jump .ent { border: 0; border-radius: 4px; font: 500 11.5px/1.5 system-ui, sans-serif; padding: 1px 8px; background: #f1f5f9; color: #334155; box-shadow: none; text-decoration: none; }
#jump button.ans { background: #d1fae5; color: #065f46; font-weight: 600; } #jump button.old { color: #64748b; }
#jump button.amb::before { content: ""; display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: #f59e0b; margin-right: 5px; vertical-align: 1px; } #jump button.amb { font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; font-size: 11px; }
#jump .ent { padding: 1px 4px 1px 6px; } #jump .ent button.sm { background: none; padding: 0 4px; color: #4338ca; font-size: 11px; }
#jump button.here, #jump .ent button.here, #jump button.ans.here { background: #e0e7ff; color: #3730a3; font-weight: 600; box-shadow: none; text-decoration: none; }
/* a rail never runs into a row with another owner */
.tools .disc.rep, .tools .disc.ai.rep { margin-top: 0; margin-bottom: 0; height: 100%; }
/* map boxes: the figure's card — white, soft shadow, state as a dot beside the name */
.ntag, .ntag.fill { border: 0; box-shadow: 0 1px 3px rgba(15,23,42,.10), 0 0 0 1px rgba(15,23,42,.06); flex-direction: row; gap: 5px; }
.ntag::before { content: ""; width: 7px; height: 7px; border-radius: 50%; flex: none; background: #cbd5e1; } .ntag.done::before { background: #10b981; } .ntag.run::before { background: #6366f1; } .ntag.fail::before { background: #ef4444; }
.ntag.fill { flex-wrap: nowrap; } .ntag b { min-width: 0; overflow-wrap: normal; font-weight: 600; } .ntag.wait, .ntag.skip { border: 0; color: var(--muted); background: #f8fafc; }
.ntag.sel { outline: 1.5px solid #6366f1; outline-offset: 0; }

/* ---- v16 ---- */
.ntag.fill { flex-direction: column; gap: 1px; position: absolute; } .ntag.fill::before { position: absolute; top: 6px; left: 6px; }
.ntag.fill b { text-align: center; } .ntag.fill small { display: block; }

/* ---- v17: one header style; the answer is the only coloured card ---- */
.who, .msg.wf .who, .msg.out .who, .msg.out.sub .who, .msg.in.sub .who, .msg.answer .who { background: #fff; box-shadow: 0 1px 0 #e2e8f0; border-bottom: 0; }
.msg.wf .who { background: var(--bg); }
.bub, .msg.me .bub, .msg.out .bub, .msg.in .bub, .msg.answer .bub, .msg.out.sub .bub, .msg.in.sub .bub { border: 0; border-radius: 8px; background: #fff; box-shadow: 0 1px 3px rgba(15,23,42,.08), 0 0 0 1px rgba(15,23,42,.05); }
.msg.answer .bub { box-shadow: inset 3px 0 0 #10b981, 0 1px 3px rgba(15,23,42,.08), 0 0 0 1px rgba(15,23,42,.05); } .msg.answer .who { background: #fff; }
.msg.answer.replaced .bub, .msg.answer:has(.role.old) .bub { box-shadow: 0 0 0 1px rgba(15,23,42,.06); }
.lull .disc { display: inline-flex; width: 15px; height: 15px; font-size: 9.5px; vertical-align: -3px; }
.f > .k.sec { font-size: 12px; font-weight: 600; color: #334155; margin-top: 16px; }

/* ---- v18 ---- */
#stage.dots .ntag, #stage.dots .ntag.fill { padding: 0; width: 12px !important; height: 12px !important; min-width: 0; border-radius: 50%; background: #fff; transform: translate(-50%, -50%); } 
#stage.dots .ntag b, #stage.dots .ntag small { display: none; } #stage.dots .ntag::before { position: static; }
button.b.paused { background: #fff; color: #92400e; border-color: #fcd34d; } button.b.paused::before { content: ""; display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: #f59e0b; margin-right: 6px; vertical-align: 1px; }

/* ---- v19 ---- */
.row.hov { background: #f1f5f9; } #thread:focus { outline: none; }
#stage.dots .ntag.sel { z-index: 3; } #stage.dots .ntag.sel b { display: block; position: absolute; left: 50%; top: -19px; transform: translateX(-50%); white-space: nowrap; font-size: 11px; color: var(--ink); background: rgba(255,255,255,.9); padding: 0 3px; border-radius: 3px; }
#stage.dots .ntag { overflow: visible; }
/* agreed polish (2+ reviewers): reading measure, pinned-header layer, waiting line, finding titles */
.bub .md { max-width: 44em; } .msg.wf .part > .md { max-width: 44em; }
.who { box-shadow: 0 1px 0 #e2e8f0, 0 8px 10px -8px rgba(15,23,42,.18); }
.lull, .lull.live { color: #64748b; }
.obj > .t { font-size: 15px; font-weight: 500; color: #0f172a; line-height: 1.5; } .lull .disc { vertical-align: -2px; } .f > .v, .f > .md { color: #475569; }
.row .last { overflow: visible; text-overflow: clip; white-space: normal; overflow-wrap: normal; min-width: 0; }
#roster { container-type: inline-size; }
@container (max-width: 400px) { .row { grid-template-columns: 10px minmax(0, 1fr) auto; row-gap: 0; } .row > :nth-child(2) { grid-column: 2; grid-row: 1; } .row > :last-child { grid-column: 3; grid-row: 1; } .row .last { grid-column: 2 / 4; grid-row: 2; font-size: 12px; } }
/* ---- v20 ---- */
header h1 { white-space: nowrap; } header .meta { white-space: normal; flex-wrap: wrap; justify-content: flex-end; row-gap: 2px; min-width: 0; } header .meta > span { white-space: nowrap; }
#thread { container-type: inline-size; }
@container (max-width: 620px) { .who { flex-wrap: wrap; row-gap: 0; } .who .ttl { white-space: normal; overflow-wrap: anywhere; min-width: 0; } .who .meta { flex-basis: 100%; order: 9; padding-left: 0; } }
.md .li .mk { color: var(--faint); }
#stage.dots .ntag.sel.side b { left: 14px; top: 50%; transform: translateY(-50%); }
#stage.dots .ntag.sel.lside b { left: auto; right: 14px; top: 50%; transform: translateY(-50%); }
#stage.dots .ntag.sel.under b { top: 14px; }
/* ---- v22 ---- */
.row .nm { white-space: normal; overflow: visible; text-overflow: clip; overflow-wrap: anywhere; min-width: 0; }
@media (max-width: 760px) { footer { grid-template-columns: auto minmax(0, 1fr); row-gap: 8px; } footer #lanes { grid-column: 1 / -1; grid-row: 1; } footer > .ctl:last-child { justify-self: end; } }
${OWN_COLORS}
`;
