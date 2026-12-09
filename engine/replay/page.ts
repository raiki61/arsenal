// 実行の再生のページ。流れの図（組んだ図の本体の SVG）と、ステップごとの出来事の並び（timeline.ts）と、ページの中のスクリプト（player.ts）を、1 枚の HTML にする。
// HTML は 1 枚で完結させる（ほかのファイルを読まない）。VS Code のビューアは body の中身を div で包み、body に左右の余白を持つので、画面の枠（#app）は、body の高さにも 100vw × 100vh にも頼らず、窓に固定する（100vw にすると、余白の分だけ右が切れた）。
// 会話の列は 1 列にし、送り手は左の欄の印で分ける（W はワークフロー、AI は AI、番号の丸は sub-agent）。色は 1 つの意味に 1 つにする: ワークフローが送った物は薄い藍、ほかのステップから入れた値は薄い琥珀、AI は紫、答えは緑（緑は答えと済みにだけ使う）。
// 左は、図を上に寄せ、その下にステップの一覧を置く。縮めて図の字が読めないときは、箱に名前だけの札を重ね、札が重なるときは図をしまって一覧だけにする（どれもオーナーが試作を見て決めた）。
// 画面の字は英語にする（skill、sub-agent などの語はそのまま）。
// 入れた日: 2026-12-10
// 外す条件: 実行の再生（engine/replay/）を外すとき。
import { homedir } from "node:os";
import { type Figure, FONT, INK, stage } from "../figure/figure";
import { type Data, player } from "./player";
import type { Timeline } from "./timeline";

// 字にした物は、bun が型を外して整えた形になる（流れの図の viewer.ts と同じ）。
const PLAYER = `(${player.toString()})();`;

// 記録の字の中の、ホームのパスを ~ に縮める（例: /home/<名前>/.arsenal/… → ~/.arsenal/…）。HTML は人に渡せる 1 枚なので、使う人の名前を出さない。
// 縮めるのは表示のためだけで、記録の字を置き換えるのはこれだけにする（ほかの字は変えない）。パスの区切りの前か、パスに使う字の続かない所にあるホームだけを縮める（/home/ab が /home/abc を縮めない）。
export function tilde<T>(value: T, home: string): T {
  const walk = (x: unknown): unknown => {
    if (typeof x === "string") {
      let out = "";
      let from = 0;
      for (let at = x.indexOf(home); at >= 0; at = x.indexOf(home, at + home.length)) {
        const next = x[at + home.length];
        if (next !== undefined && /[\w.-]/.test(next)) continue;
        out += `${x.slice(from, at)}~`;
        from = at + home.length;
      }
      return out + x.slice(from);
    }
    if (Array.isArray(x)) return x.map(walk);
    if (typeof x === "object" && x !== null) return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v)]));
    return x;
  };
  return walk(value) as T;
}

export function page(figure: Figure, timeline: Timeline): string {
  const data: Data = {
    timeline: tilde(timeline, homedir()),
    boxes: figure.boxes.map(({ id, x, y, w, h }) => ({ id, x, y, w, h })),
    edges: figure.edges.map(({ from, to, points }) => ({ from, to, points })),
  };
  // データは、スクリプトとして動かない JSON の入れ物に入れる。< を逃がして、記録の字が入れ物を閉じないようにする。
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);
  return [
    "<!doctype html>",
    '<html lang="en">',
    `<head><meta charset="utf-8"><title>Replay: ${esc(timeline.workflow)} ${esc(timeline.run)}</title>`,
    `<style>${STYLE}</style></head>`,
    "<body>",
    '<div id="app">',
    '<header><span class="tag">REPLAY</span><h1 id="title"></h1><div class="meta"><span>final status <b id="status"></b></span><span>running now <b id="live">0</b></span><span>cost <b id="cost">—</b></span><span id="when"></span></div></header>',
    '<div id="failure"></div>',
    '<div id="main">',
    `<div id="left"><div id="stage"><div id="world">${stage(figure, '<g id="over"></g>')}</div></div><div id="roster"></div></div>`,
    '<div id="side">',
    '<div id="thead"><b id="tName"></b><span id="tState"></span><span class="sp"></span><button type="button" class="b on" id="follow" title="On: the conversation switches to the step that is running and stays at its newest message. Picking a step turns it off.">Following the run</button></div>',
    '<p class="about">What each AI received is rebuilt from the workflow and step definitions in this repository, filled with the values from the run\'s records. Archon does not keep the text as sent.</p>',
    '<div id="jump"></div><div id="thread"></div><button type="button" class="newer" id="newer" hidden>↓ Newest</button></div>',
    "</div>",
    '<footer><div class="ctl"><button type="button" class="b" id="play">▶ Play</button><button type="button" class="b" id="prev" title="Back to the previous message of this step (←). Later messages leave the conversation, as they had not happened yet.">‹ msg</button><button type="button" class="b" id="next" title="Forward to the next message of this step (→)">msg ›</button><button type="button" class="b" data-sp="1">1×</button><button type="button" class="b on" data-sp="2">2×</button><button type="button" class="b" data-sp="5">5×</button></div>',
    '<div id="lanes"><div id="past"></div><div id="headline"></div></div>',
    '<div class="ctl"><span id="clock"></span><button type="button" class="b" id="fit" title="Fit the map to its pane">Fit map</button></div></footer>',
    "</div>",
    `<script type="application/json" id="data">${json}</script>`,
    `<script>${PLAYER}</script>`,
    "</body>",
    "</html>",
    "",
  ].join("\n");
}

// ページの CSS。1 行に 1 つの決まりを書く。
const STYLE = [
  // 色と字体は、流れの図と同じ物を引く（INK と FONT）。再生にだけ要る色（地、済み、注意）と、等幅の字体は、ここに足す。
  `:root{${Object.entries(INK)
    .map(([name, color]) => `--${name}:${color}`)
    .join(";")};--bg:#f8fafc;--ok:#059669;--warn:#b45309;--mono:ui-monospace,"SF Mono","Cascadia Mono",Menlo,Consolas,"Noto Sans Mono",monospace}`,
  "*{box-sizing:border-box}",
  "html,body{margin:0;overflow:hidden}",
  `body{font-family:${FONT};color:var(--strong);background:var(--bg)}`,
  "#app{position:fixed;inset:0;display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;grid-template-columns:minmax(0,1fr);overflow:hidden}",
  "header{display:flex;align-items:baseline;gap:14px;padding:10px 20px;background:#fff;border-bottom:1px solid var(--line)}",
  "header .tag{font-size:10.5px;font-weight:700;letter-spacing:2.5px;color:var(--accent)}",
  "header h1{font-size:18px;margin:0;letter-spacing:-0.3px}",
  "header .meta{margin-left:auto;font-size:12px;color:var(--muted);display:flex;gap:16px;font-variant-numeric:tabular-nums;white-space:nowrap}",
  "header .meta b{color:var(--strong)}",
  "header .meta b.bad{color:#b91c1c}",
  "#failure{background:#fef2f2;color:#b91c1c;font-size:12px;padding:5px 20px;border-bottom:1px solid #fecaca;white-space:pre-wrap}",
  "#failure:empty{padding:0;border:0}",
  "#main{display:grid;grid-template-columns:minmax(0,1fr) clamp(440px,64vw,1100px);min-height:0}",
  // 左: 図の高さは、図を組んだ大きさに合わせてスクリプトが決め、残りをステップの一覧にする
  "#left{display:grid;grid-template-rows:auto minmax(0,1fr);min-width:0;min-height:0}",
  "#stage{position:relative;overflow:hidden;cursor:grab;min-width:0;border-bottom:1px solid var(--line)}",
  "#stage.drag{cursor:grabbing}",
  "#world{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}",
  "#world svg{display:block}",
  ".veil{fill:#f8fafc;opacity:.62;transition:opacity .6s;pointer-events:none}",
  ".veil.off{opacity:0}",
  ".glow{fill:none;stroke:var(--accent);stroke-width:3;vector-effect:non-scaling-stroke;opacity:0;pointer-events:none;transition:opacity .3s}",
  ".glow.run{opacity:1;animation:pulse 1.6s ease-in-out infinite}",
  ".glow.done{opacity:.9;stroke:var(--ok);stroke-width:2}",
  ".glow.fail{opacity:1;stroke:#dc2626}",
  ".glow.skip{opacity:.7;stroke:var(--faint);stroke-dasharray:4 4;stroke-width:2}",
  ".glow.sel{opacity:1;stroke-width:5}",
  ".glow.hot{opacity:1;stroke-width:5}",
  "@keyframes pulse{50%{stroke-opacity:.3}}",
  ".hit{fill:transparent;cursor:pointer}",
  ".pill rect{fill:#fff;stroke:var(--line)}",
  ".pill text{font-size:12px;font-weight:700;fill:var(--muted)}",
  ".pill.wait{display:none}",
  ".pill.wait.got{display:inline}",
  ".pill.run rect{fill:#eef2ff;stroke:#c7d2fe}",
  ".pill.run text{fill:#4338ca}",
  ".pill.done rect{fill:#ecfdf5;stroke:#a7f3d0}",
  ".pill.done text{fill:#047857}",
  ".pill.fail rect{fill:#fee2e2;stroke:#fca5a5}",
  ".pill.fail text{fill:#b91c1c}",
  ".pill.skip text{fill:var(--faint)}",
  ".chip{position:absolute;transform:translate(-50%,-50%);background:var(--ok);color:#fff;font-weight:700;border-radius:999px;padding:.25em .8em;white-space:nowrap;pointer-events:none;box-shadow:0 4px 12px rgba(5,150,105,.4)}",
  // 縮めて図の字が読めないとき（far）は、図は線（図の中の path は、線と矢じりだけ）を残し、箱ごとに名前の札を重ねる。札は、箱が広ければ箱を覆い（fill）、狭ければ箱の真ん中に置く。
  // 札の枠で状態を出し（済みは緑、動いているのは藍、待ちは点線）、中に経過の時間か、届いた入力の数を出す。押すと、そのステップを選ぶ
  "#stage.far svg *{visibility:hidden}",
  "#stage.far svg path{visibility:visible}",
  ".ntag{display:none;position:absolute;transform:translate(-50%,-50%);flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:3px 8px;background:#fff;border:1.5px solid #cbd5e1;border-radius:8px;box-shadow:0 1px 3px rgba(15,23,42,.08);font:600 11.5px/1.2 system-ui,sans-serif;color:var(--strong);text-align:center;white-space:nowrap;cursor:pointer}",
  ".ntag.fill{transform:none;white-space:normal;padding:2px}",
  "#stage.far .ntag{display:flex}",
  ".ntag small{font:600 10px/1 system-ui,sans-serif;color:var(--muted);font-variant-numeric:tabular-nums}",
  ".ntag small:empty,.ntag:not(.fill) small{display:none}",
  ".ntag.done{border-color:#6ee7b7}",
  ".ntag.run{border-color:#6366f1}",
  ".ntag.run small{color:#4338ca}",
  ".ntag.fail{border-color:#f87171}",
  ".ntag.wait,.ntag.skip{border-style:dashed;color:var(--muted)}",
  ".ntag.sel{outline:2px solid #6366f1;outline-offset:1px}",
  "#roster{overflow:auto;padding:6px 8px;background:#fff}",
  ".row{display:grid;gap:8px;align-items:baseline;border-radius:7px;cursor:pointer;font-size:12px;padding:4px 8px;grid-template-columns:10px 118px minmax(0,1fr) auto}",
  ".row:hover{background:var(--soft)}",
  ".row:focus-visible{outline:2px solid #6366f1}",
  ".row.sel{background:#eef2ff}",
  ".row .dot{width:8px;height:8px;border-radius:50%;background:var(--line)}",
  ".row.run .dot{background:var(--accent);animation:pulse2 1.2s infinite}",
  ".row.done .dot{background:var(--ok)}",
  ".row.fail .dot{background:#dc2626}",
  ".row.skip .nm{color:var(--faint);text-decoration:line-through}",
  ".row.exec .nm{font-weight:500}",
  "@keyframes pulse2{50%{opacity:.35}}",
  ".row .nm{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
  ".row.wait .nm{color:var(--faint)}",
  ".row .last{color:var(--muted);font-size:11.5px}",
  ".row .st{color:var(--muted);font-size:11px;font-variant-numeric:tabular-nums}",
  // 右: 選んだステップの会話
  "#side{position:relative;display:grid;grid-template-rows:auto auto auto minmax(0,1fr);min-height:0;border-left:1px solid var(--line);background:var(--bg)}",
  "#thead{display:flex;align-items:center;gap:10px;padding:9px 14px;border-bottom:1px solid var(--line);background:#fff}",
  "#thead b{font-size:15px}",
  "#tState{font-size:12px;font-weight:700;color:var(--muted);font-variant-numeric:tabular-nums}",
  "#thead .sp{margin-left:auto}",
  ".about{margin:0;padding:5px 14px;font-size:11px;color:var(--muted);border-bottom:1px solid var(--line)}",
  // 飛び先の一覧: 左に組の名前（Answer、Sent、Sub-agents）、右に札を並べる。答えの札を先に、緑で出す。ほかのステップから入れた値の札は琥珀。いま読んでいる所の札に輪を付ける（here）
  "#jump{display:block;padding:6px 24px 8px;border-bottom:1px solid var(--line);background:#fff}",
  "#jump:empty{display:none}",
  "#jump .grp{display:grid;grid-template-columns:82px minmax(0,1fr);gap:2px 4px;align-items:baseline;margin-top:3px}",
  "#jump .gl{font-size:10px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:var(--faint)}",
  "#jump .gi{display:flex;flex-wrap:wrap;gap:2px 10px;align-items:center}",
  "#jump button{flex:none;white-space:nowrap;font:inherit;font-size:11px;font-weight:500;cursor:pointer;border:0;border-radius:4px;padding:2px 7px;background:#eef2ff;color:#3730a3;display:inline-flex;align-items:center;gap:5px}",
  "#jump button:hover{background:var(--soft)}",
  "#jump .ent{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:var(--body);background:var(--soft);border-radius:5px;padding:1px 6px 1px 4px}",
  "#jump .ent .disc{width:15px;height:15px;font-size:9.5px}",
  "#jump .ent button{background:none;padding:0 2px;color:var(--accent)}",
  "#jump button.ans{background:var(--ok);color:#fff;font-weight:600;padding:1px 9px;border-radius:999px}",
  "#jump button.ref{background:#fef3c7;color:#92400e;font-family:var(--mono)}",
  "#jump button.here{box-shadow:0 0 0 1.5px #6366f1}",
  "#jump button.old{background:none;color:var(--muted);border:1px solid #cbd5e1;border-radius:999px;padding:0 8px}",
  "#thread{overflow-y:auto;display:flex;flex-direction:column;min-height:0;padding:0 28px 80px}",
  // 通: 左の 36px の欄に送り手の印、右にカード。カードの頭の行は、上に貼り付く
  ".msg{align-self:flex-start;width:100%;max-width:840px;margin:16px 0 0;display:grid;grid-template-columns:36px minmax(0,1fr);font-size:14px;line-height:1.8}",
  ".msg.new{animation:rise .35s ease both}",
  "@keyframes rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}",
  // ‹ msg と msg › で着いた通を、一瞬だけ光らせる
  ".msg.flash{animation:flash 1.2s ease-out;border-radius:8px}",
  "@keyframes flash{from{background:#eef2ff}to{background:transparent}}",
  // 読み手が上へ戻して読んでいる間は、下へ送らず、このボタンを出す
  ".newer{position:absolute;right:28px;bottom:16px;z-index:5;border:0;border-radius:999px;padding:6px 14px;background:var(--accent);color:#fff;font:600 12px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 12px rgba(15,23,42,.18)}",
  ".newer[hidden]{display:none}",
  // ワークフローが送った物の後ろ（AI のした事の始まり）に、細い線を引く
  ".msg.wf+:not(.wf){margin-top:20px;padding-top:18px;border-top:1px solid var(--line)}",
  ".av{position:sticky;top:8px;align-self:start;width:24px;height:24px;margin-top:7px;border-radius:7px;display:flex;align-items:center;justify-content:center;font:700 10px/1 system-ui,sans-serif;color:#fff}",
  ".av.wfav{background:var(--accent)}",
  ".av.aiav{background:var(--body)}",
  ".av.sav{background:var(--c);border-radius:50%;font-size:11px}",
  ".bub{overflow-wrap:anywhere;background:#fff;border:1px solid var(--line);border-radius:8px;color:var(--body)}",
  ".msg.wf .bub{background:none;border:0}",
  ".msg.answer .bub{border-color:#a7f3d0}",
  ".msg.answer.replaced .bub{border-color:var(--line)}",
  ".who{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:8px;padding:7px 16px;background:#fff;border-bottom:1px solid var(--line);border-radius:8px 8px 0 0;font-size:12px;font-weight:400;color:var(--muted);letter-spacing:.2px}",
  ".msg.wf .who{background:var(--bg);border-radius:0;padding:7px 16px 5px 2px;margin-bottom:8px}",
  ".msg.call .who{background:var(--soft)}",
  ".msg.answer .who{background:#ecfdf5;border-bottom-color:#a7f3d0}",
  ".msg.answer.replaced .who{background:#fff;border-bottom-color:var(--line)}",
  ".who .ttl{font-size:13px;font-weight:600;color:var(--strong);white-space:nowrap}",
  ".who .meta{font-size:12px;color:var(--muted);min-width:0}",
  ".who .to{color:var(--strong);font-weight:500}",
  ".who .when{margin-left:auto;padding-left:8px;white-space:nowrap;font-weight:500;font-size:11px;color:var(--faint);font-variant-numeric:tabular-nums}",
  ".who .role{white-space:nowrap;flex:none;font-size:10.5px;font-weight:700;letter-spacing:.3px;border-radius:4px;padding:1px 6px;background:#d1fae5;color:#047857}",
  ".msg.answer.replaced .role{background:var(--soft);color:var(--muted)}",
  ".who .disc{width:16px;height:16px;font-size:10px}",
  ".disc{display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;border-radius:50%;background:var(--c);color:#fff;font:700 10.5px/1 system-ui,sans-serif;flex:none}",
  // 読む幅は 720px にそろえる。答えのカードは、項目の欄があるので広げる
  ".body{padding:12px 16px 14px;max-width:720px}",
  ".msg.wf .body{padding:0;max-width:none}",
  ".msg.answer .body{max-width:none}",
  ".msg.answer.replaced .body{color:var(--muted)}",
  // ワークフローが送った物: 定義の字も値も薄い藍の塊。ほかのステップから入れた値（data）だけ、薄い琥珀と等幅の札にする
  ".parts{display:flex;flex-direction:column;gap:8px}",
  ".part{background:#f4f6ff;border-radius:10px;padding:12px 16px}",
  ".part.data{background:#fffaf0}",
  ".part>:not(.ph){max-width:720px}",
  ".part>.ph{float:right;margin:0 0 4px 12px;padding:1px 7px;border-radius:4px;font:500 11px/1.6 system-ui,sans-serif;background:#e0e7ff;color:#3730a3}",
  ".part.data>.ph{background:#fef3c7;color:#92400e;font-family:var(--mono)}",
  ".md{white-space:pre-wrap}",
  ".md .h{display:block;font-size:15px;font-weight:600;color:var(--strong);margin:22px 0 6px}",
  ".md>.h:first-child{margin-top:0}",
  ".md .blank{display:block;height:10px}",
  ".md .li{display:grid;grid-template-columns:1.4em minmax(0,1fr);margin:2px 0}",
  ".md .li .mk{color:var(--faint);font-variant-numeric:tabular-nums}",
  ".md b{font-weight:700}",
  ".md code{font-family:var(--mono);font-size:.88em;background:rgba(15,23,42,.06);border-radius:4px;padding:1px 4px}",
  ".md pre{white-space:pre-wrap;overflow-wrap:anywhere;background:var(--soft);color:var(--strong);border-radius:8px;padding:10px 12px;font:12px/1.55 var(--mono);margin:8px 0}",
  ".md pre .add{color:#047857}",
  ".md pre .del{color:#b91c1c}",
  ".md .tbl{display:block;white-space:pre;overflow-x:auto;font:12.5px/1.6 var(--mono)}",
  // 形のある値（答えと、渡した値）: 名前の欄は 64px、項目の番号は右にそろえた自分の欄に置く
  ".obj{min-width:0}",
  ".chips{display:flex;flex-wrap:wrap;gap:4px;margin:2px 0 4px}",
  ".chip2{color:var(--body);background:var(--soft);border-radius:4px;padding:1px 7px;font-size:12px}",
  ".chip2 b{color:var(--muted);margin-right:4px;font-size:10.5px;font-weight:500}",
  ".f{display:grid;grid-template-columns:64px minmax(0,1fr);gap:2px 12px;margin-top:8px;align-items:baseline}",
  ".f.nest{display:block;margin-top:14px}",
  ".f>.k{font-size:12px;font-weight:500;color:var(--muted)}",
  ".f>.k.sec{margin:0 0 4px;font-size:11px}",
  "ul.sl{margin:0;padding-left:20px}",
  ".sl li{margin:2px 0}",
  ".empty{color:var(--muted);font-style:italic}",
  ".cards{display:flex;flex-direction:column;margin-top:2px}",
  ".entry{display:grid;grid-template-columns:minmax(3ch,max-content) minmax(0,1fr);column-gap:10px;align-items:baseline;border-top:1px solid var(--line);padding:20px 0}",
  ".cards>.entry:first-child{border-top:0;padding-top:6px}",
  ".n{text-align:right;font:700 12px/1.5 system-ui,sans-serif;font-variant-numeric:tabular-nums;color:var(--body)}",
  // ツールの行: 送り手の印（通と同じ 36px の欄）、道具、引数、時刻。送り手が変わる行に丸、同じ送り手が続く行には、その色の細い縦の線（rep）
  ".tools{align-self:flex-start;width:100%;max-width:840px;margin-top:6px;font:12px/1.5 var(--mono);color:var(--body);overflow-wrap:anywhere}",
  ".tools div{display:grid;grid-template-columns:36px 48px minmax(0,1fr) auto;gap:0 8px;align-items:baseline;padding:2px 0}",
  ".tools .disc{width:18px;height:18px;margin-left:3px;font-size:10px}",
  ".tools .disc.ai{background:var(--body);border-radius:6px;font-size:8.5px;width:20px;margin-left:2px}",
  ".tools .disc.rep,.tools .disc.ai.rep{opacity:.45;width:2px;height:18px;border-radius:1px;font-size:0;margin-left:11px}",
  ".tools .tn{color:var(--strong);font-weight:500;font-size:11.5px}",
  ".tools .arg{overflow-wrap:anywhere}",
  ".tools .dir{color:var(--faint);font-size:11.5px}",
  ".tools .base{display:inline-block;white-space:nowrap;color:var(--strong);font-weight:600}",
  ".tools .at{padding-right:16px;color:var(--faint);font:11px/1.6 system-ui,sans-serif;font-variant-numeric:tabular-nums}",
  ".lull{align-self:flex-start;margin-top:8px;padding:0 0 0 36px;font-size:11.5px;color:var(--faint);font-variant-numeric:tabular-nums}",
  ".lull.live{color:var(--accent)}",
  ".round{align-self:stretch;margin-top:14px;font-size:11px;font-weight:800;letter-spacing:1px;color:var(--muted);border-top:2px solid var(--line);padding-top:4px;text-transform:uppercase}",
  ".err{align-self:stretch;margin-top:10px;font:12px/1.5 var(--mono);white-space:pre-wrap;color:#b91c1c;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:6px 10px;overflow-wrap:anywhere}",
  ".notice{align-self:stretch;margin-top:10px;font-size:12px;color:var(--warn);background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:5px 10px;overflow-wrap:anywhere;white-space:pre-wrap}",
  ".hint{color:var(--faint);font-size:12.5px;text-align:center;margin-top:30px}",
  // 下: 再生の操作と帯。選んだボタン（速さ、Follow）は薄い藍にする
  "footer{background:#fff;border-top:1px solid var(--line);padding:9px 20px 11px;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:14px;align-items:center}",
  "button.b{font:inherit;font-size:12px;font-weight:700;border:1px solid var(--line);background:#fff;color:var(--strong);border-radius:8px;padding:5px 10px;cursor:pointer;white-space:nowrap}",
  "button.b:hover{background:var(--soft)}",
  "button.b.on{background:#eef2ff;color:#4338ca;border-color:#c7d2fe}",
  "#play{width:84px;background:var(--accent)!important;color:#fff!important;border-color:var(--accent)!important}",
  ".ctl{display:flex;gap:6px;align-items:center}",
  "#clock{font-size:12px;font-variant-numeric:tabular-nums;color:var(--muted);min-width:92px;text-align:right}",
  "#lanes{position:relative;height:46px;cursor:pointer;border-radius:8px;background:var(--bg);border:1px solid var(--line);overflow:hidden}",
  "#lanes .bar{position:absolute;height:3px;border-radius:2px;background:var(--faint)}",
  "#lanes .bar.sel{background:var(--accent);height:4px}",
  "#lanes .gap{position:absolute;top:0;bottom:0;border-left:1px dashed #cbd5e1;font-size:9.5px;color:var(--faint);padding:1px 0 0 3px;white-space:nowrap;pointer-events:none}",
  "#lanes .gap.left{border-left:0;border-right:1px dashed #cbd5e1;padding:1px 3px 0 0}",
  "#past{position:absolute;top:0;bottom:0;left:0;background:rgba(79,70,229,.07)}",
  "#headline{position:absolute;top:0;bottom:0;width:2px;background:var(--accent);box-shadow:0 0 6px rgba(79,70,229,.6)}",
].join("\n");
