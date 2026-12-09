// 実行の再生のページ。流れの図（組んだ図の本体の SVG）と、ステップごとの出来事の並び（timeline.ts）と、ページの中のスクリプト（player.ts）を、1 枚の HTML にする。
// HTML は 1 枚で完結させる（ほかのファイルを読まない）。VS Code のビューアは body の中身を div で包み、body に左右の余白を持つので、画面の枠（#app）は、body の高さにも 100vw × 100vh にも頼らず、窓に固定する（100vw にすると、余白の分だけ右が切れた）。
// 会話の列は、送り手で左右に分ける。ワークフローが送った物（systemPrompt、prompt）は右、AI が言った事と答えは左、sub-agent とのやり取りは左で字下げする（オーナーが試作を見て決めた）。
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
    '<header><span class="tag">REPLAY</span><h1 id="title"></h1><div class="meta"><span>status <b id="status"></b></span><span>running <b id="live">0</b></span><span>cost <b id="cost">—</b></span><span id="when"></span></div></header>',
    '<div id="failure"></div>',
    '<div id="main">',
    `<div id="left"><div id="stage"><div id="world">${stage(figure, '<g id="over"></g>')}</div></div><div id="roster"></div></div>`,
    '<div id="side">',
    '<div id="thead"><b id="tName"></b><span id="tState"></span><span class="sp"></span><button type="button" class="b on" id="follow" title="Switch to the running step automatically">Follow</button></div>',
    '<p class="about">What each AI received is rebuilt from the workflow and step definitions in this repository, filled with the values from the run\'s records. Archon does not keep the text as sent.</p>',
    '<div id="jump"></div><div id="thread"></div></div>',
    "</div>",
    '<footer><div class="ctl"><button type="button" class="b" id="play">▶ Play</button><button type="button" class="b" id="prev" title="Previous event (←)">◀</button><button type="button" class="b" id="next" title="Next event (→)">▶</button><button type="button" class="b" data-sp="1">1×</button><button type="button" class="b on" data-sp="2">2×</button><button type="button" class="b" data-sp="5">5×</button></div>',
    '<div id="lanes"><div id="past"></div><div id="headline"></div></div>',
    '<div class="ctl"><span id="clock"></span><button type="button" class="b" id="fit">Fit</button></div></footer>',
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
  // 色と字体は、流れの図と同じ物を引く（INK と FONT）。再生にだけ要る色（地、済み、注意）は、ここに足す。
  `:root{${Object.entries(INK)
    .map(([name, color]) => `--${name}:${color}`)
    .join(";")};--bg:#f8fafc;--ok:#059669;--warn:#b45309}`,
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
  "#main{display:grid;grid-template-columns:minmax(0,1fr) clamp(440px,58vw,1000px);min-height:0}",
  "#left{display:grid;grid-template-rows:minmax(0,1fr) auto;min-width:0;min-height:0}",
  "#stage{position:relative;overflow:hidden;cursor:grab;min-width:0}",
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
  "#roster{padding:6px 8px;border-top:1px solid var(--line);background:#fff}",
  ".row:hover{background:var(--soft)}",
  ".row .dot{width:8px;height:8px;border-radius:50%;background:var(--line)}",
  ".row.run .dot{background:var(--accent);animation:pulse2 1.2s infinite}",
  ".row.done .dot{background:var(--ok)}",
  ".row.fail .dot{background:#dc2626}",
  ".row.skip .nm{color:var(--faint);text-decoration:line-through}",
  ".row.exec .nm{font-weight:500}",
  "@keyframes pulse2{50%{opacity:.35}}",
  ".row .nm{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
  ".row.wait .nm{color:var(--faint)}",
  ".row .st{color:var(--muted);font-size:11px;font-variant-numeric:tabular-nums}",
  "#thead b{font-size:15px}",
  "#tState{font-size:12px;font-weight:700;color:var(--muted);font-variant-numeric:tabular-nums}",
  "#thead .sp{margin-left:auto}",
  ".about{margin:0;padding:5px 14px;font-size:11px;color:var(--muted);border-bottom:1px solid var(--line)}",
  "#jump:empty{display:none}",
  "#jump button:hover{background:var(--soft)}",
  ".msg.new{animation:rise .35s ease both}",
  "@keyframes rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}",
  ".md{white-space:pre-wrap}",
  ".part{margin:0}",
  ".obj{min-width:0}",
  ".chips{display:flex;flex-wrap:wrap;gap:4px;margin:2px 0 4px}",
  "ul.sl{margin:0;padding-left:20px}",
  ".sl li{margin:2px 0}",
  ".empty{color:var(--muted);font-style:italic}",
  ".tools .by{color:var(--c);font-weight:700;font-family:inherit}",
  ".lull.live{color:var(--accent);border-color:#c7d2fe}",
  ".round{align-self:stretch;margin-top:14px;font-size:11px;font-weight:800;letter-spacing:1px;color:var(--muted);border-top:2px solid var(--line);padding-top:4px;text-transform:uppercase}",
  ".err{align-self:stretch;margin-top:10px;font:12px/1.5 ui-monospace,monospace;white-space:pre-wrap;color:#b91c1c;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:6px 10px;overflow-wrap:anywhere}",
  ".fail{align-self:stretch;margin-top:10px;font-size:12px;color:var(--warn);background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:5px 10px;overflow-wrap:anywhere;white-space:pre-wrap}",
  ".hint{color:var(--faint);font-size:12.5px;text-align:center;margin-top:30px}",
  "footer{background:#fff;border-top:1px solid var(--line);padding:9px 20px 11px;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:14px;align-items:center}",
  "button.b{font:inherit;font-size:12px;font-weight:700;border:1px solid var(--line);background:#fff;color:var(--strong);border-radius:8px;padding:5px 10px;cursor:pointer;white-space:nowrap}",
  "button.b:hover{background:var(--soft)}",
  "button.b.on{background:var(--strong);color:#fff;border-color:var(--strong)}",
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
  "#side{display:grid;grid-template-rows:auto auto auto minmax(0,1fr);min-height:0;border-left:1px solid var(--line);background:var(--bg)}",
  "#thead{display:flex;align-items:center;gap:10px;padding:9px 14px;border-bottom:1px solid var(--line);background:#fff}",
  "#thread{overflow-y:auto;display:flex;flex-direction:column;min-height:0;padding:0 24px 80px}",
  ".msg{align-self:flex-start;width:min(84%,780px);margin-top:22px;font-size:14px;line-height:1.7}",
  ".msg.sub{margin-left:28px;width:min(calc(84% - 28px),752px)}",
  ".msg.wf{align-self:flex-end}",
  ".who{letter-spacing:.2px;position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:var(--body);padding:8px 2px 6px;background:var(--bg)}",
  ".msg.wf .who{text-align:right;justify-content:flex-end;color:var(--body)}",
  ".who .when{margin-left:auto;font-weight:500;font-size:11px;color:var(--faint);font-variant-numeric:tabular-nums}",
  ".msg.wf .who .when{margin-left:0;order:-1;margin-right:auto}",
  ".who .role{display:inline-block;margin-right:6px;vertical-align:1px;white-space:nowrap;flex:none;margin:0;font-size:10.5px;font-weight:700;letter-spacing:.3px;border-radius:4px;padding:1px 6px;background:#ede9fe;color:#5b21b6}",
  ".msg.wf .who .role{white-space:nowrap;flex:none;margin:0;font-size:10.5px;font-weight:700;letter-spacing:.3px;border-radius:4px;padding:1px 6px;background:#e0e7ff;color:#3730a3}",
  ".who .role.ans{background:#d1fae5;color:#047857}",
  ".who .role.old{background:var(--soft);color:var(--muted)}",
  ".who .role.sa{background:color-mix(in srgb,var(--c) 14%,#fff);color:color-mix(in srgb,var(--c) 80%,#000)}",
  ".who .role.sa.to{background:#fff;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--c) 45%,#fff)}",
  ".disc{display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;border-radius:50%;background:var(--c);color:#fff;font:700 10.5px/1 system-ui,sans-serif;flex:none}",
  ".who .num{color:#fff}",
  ".bub{overflow-wrap:anywhere;background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px;box-shadow:0 1px 2px rgba(15,23,42,.05);color:var(--strong);font-size:14px;line-height:1.7}",
  ".msg.me .bub{background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px;box-shadow:0 1px 2px rgba(15,23,42,.05);color:var(--strong);font-size:14px;line-height:1.7}",
  ".msg.out .bub{border-left:3px solid var(--c,#a5b4fc);background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px;box-shadow:0 1px 2px rgba(15,23,42,.05);color:var(--strong);font-size:14px;line-height:1.7}",
  ".msg.in .bub{border-left:3px solid var(--c,#a5b4fc);border:1px solid var(--line);border-radius:12px;padding:14px 16px;box-shadow:0 1px 2px rgba(15,23,42,.05);color:var(--strong);font-size:14px;line-height:1.7;background:color-mix(in srgb,var(--c) 4%,#fff)}",
  ".msg.sub .bub{border-left:2px solid var(--c);border-radius:4px 12px 12px 4px}",
  ".msg.answer .bub{background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px;color:var(--strong);font-size:14px;line-height:1.7;border-color:#c7d2fe;box-shadow:0 4px 16px rgba(15,23,42,.08)}",
  ".msg.quiet .bub{background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px;box-shadow:0 1px 2px rgba(15,23,42,.05);font-size:14px;line-height:1.7;color:var(--body)}",
  ".msg.input .bub{background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px;box-shadow:0 1px 2px rgba(15,23,42,.05);font-size:14px;line-height:1.7;color:var(--body)}",
  ".note{text-align:right}",
  ".md .h{display:block;font-size:15px;font-weight:700;color:var(--strong);margin:18px 0 6px}",
  ".md>.h:first-child{margin-top:0}",
  ".part>.md>.h:first-child{margin-top:0}",
  ".md .gap{display:block;height:8px}",
  ".md .li{display:block;padding-left:1.1em;text-indent:-1.1em;margin:2px 0}",
  ".md b{font-weight:700}",
  ".md code{font-family:ui-monospace,monospace;font-size:.9em;background:var(--soft);border-radius:4px;padding:1px 4px}",
  ".md pre{white-space:pre-wrap;overflow-wrap:anywhere;background:var(--soft);color:var(--strong);border-radius:8px;padding:10px 12px;font:12.5px/1.6 ui-monospace,monospace;margin:8px 0}",
  ".md pre .add{color:#047857}",
  ".md pre .del{color:#b91c1c}",
  ".md .tbl{display:block;white-space:pre;overflow-x:auto;font:12.5px/1.6 ui-monospace,monospace}",
  ".part.ref{background:#f8f9ff;border-radius:8px;padding:10px 12px;margin:10px 0 0}",
  ".part>.ph{top:30px;z-index:1;position:static;float:right;margin:0 0 4px 12px;padding:1px 7px;border-radius:4px;background:#e0e7ff;color:#3730a3;font-size:11px;font-weight:600;letter-spacing:0}",
  ".ph .src{font-family:ui-monospace,monospace;font-weight:600}",
  ".f{display:grid;grid-template-columns:84px minmax(0,1fr);gap:2px 12px;margin-top:8px;align-items:baseline}",
  ".f>.k{font-size:11px;font-weight:600;color:var(--muted);letter-spacing:0}",
  ".f.nest{display:block;margin-top:14px}",
  ".f>.k.sec{margin-top:8px;color:var(--muted);margin:0 0 4px;font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.5px}",
  ".code{background:var(--soft);border-radius:6px;padding:3px 8px;font:12.5px/1.6 ui-monospace,monospace;color:var(--strong)}",
  ".cards{display:flex;flex-direction:column;gap:0;margin-top:2px}",
  ".card{border-left:3px solid var(--faint);background:none;border:0;border-top:1px solid var(--line);border-radius:0;padding:14px 0 14px 30px;position:relative}",
  ".card .card{border-width:0 0 0 3px;background:none;border:0;border-top:1px solid var(--line);border-radius:0;padding:14px 0 14px 30px;position:relative}",
  ".cards>.card:first-child{border-top:0;padding-top:6px}",
  ".card.pick{background:#f0fdf4}",
  ".n{font-size:10.5px;font-weight:800;margin-right:6px;line-height:21px;float:none;position:absolute;left:0;top:16px;font:600 11.5px/1.5 system-ui,sans-serif;font-variant-numeric:tabular-nums;color:var(--faint);margin:0}",
  ".cards>.card:first-child>.n{top:8px}",
  ".obj>.t{font-size:14.5px;font-weight:650;line-height:1.55;margin-bottom:2px}",
  ".badge{font-weight:700;border-radius:4px;padding:1px 6px;font-size:10.5px;vertical-align:1px}",
  ".chip2{color:var(--body);background:var(--soft);border-radius:4px;padding:1px 7px;font-size:12px}",
  ".chip2 b{color:var(--muted);margin-right:4px;font-size:10.5px;font-weight:600}",
  ".tools{overflow-wrap:anywhere;align-self:flex-start;width:min(84%,780px);margin-top:10px;background:#fff;border:1px solid var(--line);border-radius:12px;box-shadow:0 1px 2px rgba(15,23,42,.05);padding:6px 14px;font:12.5px/1.6 ui-monospace,monospace;color:var(--body)}",
  ".tools div{padding-left:1.2em;display:grid;grid-template-columns:42px 20px 52px minmax(0,1fr);gap:8px;align-items:baseline;padding:3px 0;text-indent:0;border-top:1px solid var(--soft)}",
  ".tools div:first-child{border-top:0}",
  ".tools .at{color:var(--faint);font-size:11px;font-variant-numeric:tabular-nums}",
  ".tools .tn{color:var(--strong);font-weight:600}",
  ".tools .dir{color:var(--faint)}",
  ".tools .base{color:var(--strong);font-weight:600}",
  ".tools .arg{overflow-wrap:anywhere}",
  ".lull{align-self:center;margin-top:10px;font-size:12px;color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:3px 14px;font-variant-numeric:tabular-nums;background:#fff}",
  "#jump{display:flex;overflow-x:auto;scrollbar-width:thin;gap:4px;border-bottom:1px solid var(--line);flex-wrap:wrap;overflow:visible;padding:8px 24px;background:#fff}",
  ".jumprow{flex-wrap:wrap;overflow:visible;padding:8px 24px;background:#fff}",
  "#jump button{flex:none;white-space:nowrap;font:inherit;font-size:11px;cursor:pointer;border:0;border-left:0;background:var(--soft);border-radius:4px;padding:2px 8px;font-weight:600;color:var(--body);display:inline-flex;align-items:center;gap:5px}",
  '#jump button::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--c,var(--faint))}',
  ".row{display:grid;gap:8px;align-items:center;border-radius:7px;cursor:pointer;font-size:12px;padding:4px 8px;grid-template-columns:10px 118px minmax(0,1fr) auto}",
  // 失敗したステップの行は、注意の箱の決まり（.fail）にも当たる（字の名前が同じ）。前の版の見え方を変えないため、角だけをここで決める。直すなら、注意の箱の名前を替える
  ".row.fail{border-radius:8px}",
  ".row .last{color:var(--muted);white-space:nowrap;font-size:11.5px;overflow:hidden;text-overflow:ellipsis}",
  ".row.sel{box-shadow:none;background:#eef2ff}",
].join("\n");
