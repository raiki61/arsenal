// 実行の再生のページの CSS。1 行に 1 つの決まりを書く。HTML の style に入る。
// CSS のファイルにしない訳は、流れの図の CSS（engine/figure/style.ts の頭）と同じ: engine/ のコードは TypeScript だけにする決まり（検査 code-is-typescript）。
// 図の部品の決まり（箱、線、札）は、図の部品（map.ts の MAP_STYLE）が持ち、ここは、その位置に入れる。
// 入れた日: 2026-12-10
// 外す条件: replay.ts の頭と同じ。
import { FONT, VARS } from "../../figure/look";
import { MAP_STYLE } from "./map";

export const STYLE = [
  // 色と字体は、流れの図と同じ物を引く（VARS と FONT）。再生にだけ要る色（済み、注意）と、等幅の字体は、ここに足す。
  `:root{${VARS};--ok:#059669;--warn:#b45309;--mono:ui-monospace,"SF Mono","Cascadia Mono",Menlo,Consolas,"Noto Sans Mono",monospace}`,
  // 色は全部ページの側で決め、見る側の既定に任せない。VS Code のビューアは、暗いテーマのとき、ページの前に暗い画面の色（字、code、a、blockquote、kbd）を足し、地を透明にするので、明るい札の上で字が抜けた。
  // 配色を明るい物と宣言し（ボタン、スクロールバーなどの既定の色）、根の地と字を決め、ビューアが色を足す要素は、親の字の色を継いで地を持たない形に戻す（地の要る物は、下の決まりが足す）
  "html{color-scheme:light;color:var(--strong);background:var(--bg)}",
  "a,code,kbd,blockquote{color:inherit;background:none}",
  "*{box-sizing:border-box}",
  "html,body{margin:0;overflow:hidden}",
  `body{font-family:${FONT};color:var(--strong);background:var(--bg)}`,
  "#app{position:fixed;inset:0;display:grid;grid-template-rows:auto auto auto minmax(0,1fr) auto;grid-template-columns:minmax(0,1fr);overflow:hidden}",
  "header{display:flex;align-items:baseline;gap:14px;padding:10px 20px;background:#fff;border-bottom:1px solid var(--line)}",
  "header .tag{font-size:10.5px;font-weight:700;letter-spacing:2.5px;color:var(--accent)}",
  // 上の帯: 名前は折り返さない。状態の欄は、入らなければ右に寄せて 2 行目へ送る（欄の中では切らない）
  "header h1{font-size:18px;margin:0;letter-spacing:-0.3px;white-space:nowrap}",
  "header .meta{margin-left:auto;min-width:0;font-size:12px;color:var(--muted);display:flex;flex-wrap:wrap;justify-content:flex-end;gap:2px 16px;font-variant-numeric:tabular-nums}",
  "header .meta>span{white-space:nowrap}",
  "header .meta b{color:var(--strong)}",
  "header .meta b.bad{color:#b91c1c}",
  "#failure{background:#fef2f2;color:#b91c1c;font-size:12px;padding:5px 20px;border-bottom:1px solid #fecaca;white-space:pre-wrap}",
  "#failure:empty{padding:0;border:0}",
  "#main{display:grid;grid-template-columns:minmax(0,1fr) clamp(440px,64vw,1100px);min-height:0}",
  // 図の帯: ページの上の全幅。図は縮めずに横の真ん中に置く。帯の高さは、1 倍の図の高さと上下 12px の余白まで（拡大した分は、ページの中のスクリプトが、帯の高さに数えない）。図が帯より広いときと、拡大したときは、帯の中を送る
  // 拡大縮小のボタンは、帯の右の隅に、図の欄と別の欄を取って置く（図の上に重ねると、拡大したときに箱を隠した）
  "#band{display:grid;grid-template-columns:minmax(0,1fr) auto;border-bottom:1px solid var(--line)}",
  "#stage{overflow:auto;padding:12px}",
  // 図の周りの余白は帯が持つ（図の配置は余白 0）ので、線の太さと箱の影は、図の外へ描く
  "#map{display:block;margin:0 auto;overflow:visible}",
  "#zoom{display:flex;gap:4px;align-self:start;padding:8px 8px 0 0}",
  // 拡大縮小のボタン: 小さく、押せる大きさ（24px）は保つ。押せないときは薄くする
  ".z{min-width:24px;height:24px;padding:0 6px;border:1px solid var(--line);border-radius:6px;background:#fff;color:var(--strong);font:600 12px/1 system-ui,sans-serif;cursor:pointer}",
  ".z:hover{background:var(--soft)}",
  ".z:disabled{opacity:.4;cursor:default}",
  // 図の部品の決まり（図の部品が持つ）
  ...MAP_STYLE,
  "#roster{min-height:0;overflow:auto;padding:6px 8px;background:#fff;container:roster/inline-size}",
  ".row{display:grid;gap:8px;align-items:baseline;border-radius:7px;cursor:pointer;font-size:12px;padding:4px 8px;grid-template-columns:10px 118px minmax(0,1fr) auto}",
  ".row:hover,.row.hot{background:var(--soft)}",
  ".row:focus-visible{outline:2px solid #6366f1}",
  ".row.sel{background:#eef2ff}",
  ".row .dot{width:8px;height:8px;border-radius:50%;background:var(--line)}",
  ".row.run .dot{background:var(--accent);animation:pulse2 1.2s infinite}",
  ".row.done .dot{background:var(--ok)}",
  ".row.fail .dot{background:#dc2626}",
  ".row.skip .nm{color:var(--faint);text-decoration:line-through}",
  ".row.exec .nm{font-weight:500}",
  "@keyframes pulse2{50%{opacity:.35}}",
  // 名前は切らずに折り返す
  ".row .nm{font-weight:700;min-width:0;overflow-wrap:anywhere}",
  ".row.wait .nm{color:var(--faint)}",
  ".row .last{min-width:0;color:var(--muted);font-size:11.5px;overflow-wrap:anywhere}",
  ".row .st{color:var(--muted);font-size:11px;font-variant-numeric:tabular-nums;white-space:nowrap}",
  // 一覧が 400px より狭いときは、最後の出来事を名前の下の行へ送る
  "@container roster (max-width:400px){.row{grid-template-columns:10px minmax(0,1fr) auto;row-gap:0}.row .last{grid-column:2/4;grid-row:2}}",
  // 右: 選んだステップの会話
  "#side{position:relative;display:grid;grid-template-rows:auto auto minmax(0,1fr);min-height:0;border-left:1px solid var(--line);background:var(--bg)}",
  "#thead{display:flex;align-items:center;gap:10px;padding:9px 14px;border-bottom:1px solid var(--line);background:#fff}",
  "#thead b{font-size:15px}",
  "#tState{font-size:12px;font-weight:700;color:var(--muted);font-variant-numeric:tabular-nums}",
  "#thead .sp{margin-left:auto}",
  // 飛び先の一覧: 左に組の名前（Answer、Sent、Sub-agents、Calls）、右に札を並べる。札は 1 種類（薄い地、角 4px、枠なし）にし、色は点だけで出す（ほかのステップから入れた値は琥珀の点と等幅の字）。
  // 答えの札だけ緑の地にし、先に置く。いま読んでいる所の札（here）は藍の地にする
  "#jump{display:block;padding:6px 24px 8px;border-bottom:1px solid var(--line);background:#fff}",
  // 空のときも、行は残して高さだけを 0 にする（消すと、会話の列が 1 つ上の、中身の高さの行に入り、列の中を送れなかった）
  "#jump:empty{padding:0;border:0}",
  "#jump .grp{display:grid;grid-template-columns:82px minmax(0,1fr);gap:2px 4px;align-items:baseline;margin-top:3px}",
  "#jump .gl{font-size:10px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:var(--faint)}",
  // Sent の組の見出しの横の印: マウスを乗せるかフォーカスすると、送った文が組み直した物だという説明を出す（いつも出すと、会話の列の縦を 2 行取った）
  ".info{position:relative;display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;margin-left:5px;vertical-align:1px;border-radius:50%;background:var(--soft);color:var(--muted);font:700 9.5px/1 system-ui,sans-serif;letter-spacing:0;text-transform:none;cursor:help}",
  ".info:focus-visible{outline:2px solid #6366f1}",
  ".info .tip{display:none;position:absolute;left:0;top:18px;z-index:6;width:340px;max-width:60vw;padding:6px 10px;border-radius:6px;background:#fff;box-shadow:0 4px 12px rgba(15,23,42,.18);color:var(--body);font:400 11.5px/1.5 system-ui,sans-serif}",
  ".info:hover .tip,.info:focus .tip{display:block}",
  "#jump .gi{display:flex;flex-wrap:wrap;gap:2px 10px;align-items:center}",
  "#jump button{flex:none;white-space:nowrap;font:500 11.5px/1.5 system-ui,sans-serif;cursor:pointer;border:0;border-radius:4px;padding:1px 8px;background:var(--soft);color:var(--body);display:inline-flex;align-items:center;gap:5px}",
  "#jump button:hover{background:var(--line)}",
  "#jump .ent{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:var(--body);background:var(--soft);border-radius:4px;padding:1px 4px 1px 6px}",
  "#jump .ent .disc{width:15px;height:15px;font-size:9.5px}",
  "#jump .ent button{background:none;padding:0 4px;font-size:11px;color:#4338ca}",
  "#jump button.ans{background:#d1fae5;color:#065f46;font-weight:600}",
  "#jump button.ref{font-family:var(--mono);font-size:11px}",
  '#jump button.ref::before{content:"";flex:none;width:6px;height:6px;border-radius:50%;background:#f59e0b}',
  "#jump button.old{color:var(--muted)}",
  "#jump button.here{background:#e0e7ff;color:#3730a3;font-weight:600}",
  // 会話の列は、中の物を折り返して、横にはスクロールしない（はみ出しを隠して切ることはしない）。押すとキーの入力を受けるが、輪は出さない
  "#thread{overflow-y:auto;display:flex;flex-direction:column;min-height:0;padding:0 28px 80px;container:talk/inline-size}",
  "#thread:focus{outline:none}",
  // 通: 左の 36px の欄に送り手の印、右にカード。カードの頭の行は、上に貼り付く
  ".msg{align-self:flex-start;width:100%;max-width:840px;margin:16px 0 0;display:grid;grid-template-columns:36px minmax(0,1fr);font-size:14px;line-height:1.8}",
  ".msg.new{animation:rise .35s ease both}",
  "@keyframes rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}",
  // ‹ msg と msg › で着いた通を、一瞬だけ光らせる（光らせるのはスクリプト。光る地の角）
  ".msg{border-radius:8px}",
  // 読み手が上へ戻して読んでいる間は、下へ送らず、このボタンを出す
  ".newer{position:absolute;right:28px;bottom:16px;z-index:5;border:0;border-radius:999px;padding:6px 14px;background:var(--accent);color:#fff;font:600 12px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 12px rgba(15,23,42,.18)}",
  ".newer[hidden]{display:none}",
  // ワークフローが送った物の後ろ（AI のした事の始まり）に、細い線を引く
  ".msg.wf+:not(.wf){margin-top:20px;padding-top:18px;border-top:1px solid var(--line)}",
  ".av{position:sticky;top:8px;align-self:start;width:24px;height:24px;margin-top:7px;border-radius:7px;display:flex;align-items:center;justify-content:center;font:700 10px/1 system-ui,sans-serif;color:#fff}",
  ".av.wfav{background:var(--accent)}",
  ".av.aiav{background:var(--body)}",
  ".av.sav{background:var(--c);border-radius:50%;font-size:11px}",
  // カードは枠なし、角 8px、薄い 2 重の影。色を付けるのは答えだけ（左に 3px の緑）。使われなかった答えは、影も弱くする
  ".bub{overflow-wrap:anywhere;background:#fff;border-radius:8px;box-shadow:0 1px 3px rgba(15,23,42,.08),0 0 0 1px rgba(15,23,42,.05);color:var(--body)}",
  ".msg.wf .bub{background:none;box-shadow:none}",
  ".msg.answer .bub{box-shadow:inset 3px 0 0 var(--ok),0 1px 3px rgba(15,23,42,.08),0 0 0 1px rgba(15,23,42,.05)}",
  ".msg.answer.replaced .bub{box-shadow:0 0 0 1px rgba(15,23,42,.06)}",
  // 頭の行は 1 つの見た目: 白い地、下に 1px の線と、下へ落ちる薄い影（上に貼り付いた頭の下を字が通るのが見える）。薄い地は、ワークフローの頭だけ
  ".who{position:sticky;top:0;z-index:2;display:flex;align-items:baseline;gap:8px;padding:7px 16px;background:#fff;box-shadow:0 1px 0 var(--line),0 8px 10px -8px rgba(15,23,42,.18);border-radius:8px 8px 0 0;font-size:12px;font-weight:400;color:var(--muted);letter-spacing:.2px}",
  ".msg.wf .who{background:var(--bg);border-radius:0;padding:7px 16px 5px 2px;margin-bottom:8px}",
  ".who .ttl{font-size:13px;font-weight:600;color:var(--strong);white-space:nowrap}",
  ".who .meta{font-size:12px;color:var(--muted);min-width:0}",
  // 会話の列が 620px より狭いときは、何をした（meta）を 2 行目へ送り、長い名前は折り返す。名前は、時刻の分（72px）を残して折り返し、時刻を 1 行目に置く
  "@container talk (max-width:620px){.who{flex-wrap:wrap;row-gap:0}.who .ttl{white-space:normal;overflow-wrap:anywhere;min-width:0;max-width:calc(100% - 72px)}.who .meta{flex-basis:100%;order:1}}",
  ".who .to{color:var(--strong);font-weight:500}",
  ".who .when{margin-left:auto;padding-left:8px;white-space:nowrap;font-weight:500;font-size:11px;color:var(--faint);font-variant-numeric:tabular-nums}",
  ".who .role{white-space:nowrap;flex:none;font-size:10.5px;font-weight:700;letter-spacing:.3px;border-radius:4px;padding:1px 6px;background:#d1fae5;color:#047857}",
  ".msg.answer.replaced .role{background:var(--soft);color:var(--muted)}",
  ".who .disc{width:16px;height:16px;font-size:10px;vertical-align:-3px}",
  ".disc{display:inline-flex;align-items:center;justify-content:center;width:17px;height:17px;border-radius:50%;background:var(--c);color:#fff;font:700 10.5px/1 system-ui,sans-serif;flex:none}",
  ".body{padding:12px 16px 14px}",
  ".msg.wf .body{padding:0}",
  ".msg.answer.replaced .body{color:var(--muted)}",
  // ワークフローが送った物: 定義の字も値も薄い藍の塊。ほかのステップから入れた値（data）だけ、薄い琥珀と等幅の札にする
  ".parts{display:flex;flex-direction:column;gap:8px}",
  ".part{background:#f4f6ff;border-radius:10px;padding:12px 16px}",
  ".part.data{background:#fffaf0}",
  ".part>.ph{float:right;margin:0 0 4px 12px;padding:1px 7px;border-radius:4px;font:500 11px/1.6 system-ui,sans-serif;background:#e0e7ff;color:#3730a3}",
  ".part.data>.ph{background:#fef3c7;color:#92400e;font-family:var(--mono)}",
  // 文の読む幅は 44em まで（答えの項目の欄も、文の所は同じ）
  ".md{white-space:pre-wrap;max-width:44em}",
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
  ".chip2 .mono{font:11.5px var(--mono)}",
  // パスとコードの値（words.ts の頭の決まり）。切らずに折り返す
  ".code{display:inline-block;max-width:100%;box-sizing:border-box;white-space:pre-wrap;overflow-wrap:anywhere;background:var(--soft);color:var(--strong);border-radius:6px;padding:2px 8px;font:12px/1.55 var(--mono)}",
  ".f{display:grid;grid-template-columns:64px minmax(0,1fr);gap:2px 12px;margin-top:8px;align-items:baseline}",
  ".f.nest{display:block;margin-top:14px}",
  ".f>.k{font-size:12px;font-weight:500;color:var(--muted)}",
  ".f>.k.sec{margin:0 0 4px;font-weight:600;color:var(--body)}",
  "ul.sl{margin:0;padding-left:20px}",
  ".sl li{margin:2px 0}",
  ".empty{color:var(--muted);font-style:italic}",
  ".cards{display:flex;flex-direction:column;margin-top:2px}",
  ".entry{display:grid;grid-template-columns:minmax(3ch,max-content) minmax(0,1fr);column-gap:10px;align-items:baseline;border-top:1px solid var(--line);padding:20px 0}",
  ".cards>.entry:first-child{border-top:0;padding-top:6px}",
  ".n{text-align:right;font:700 12px/1.5 system-ui,sans-serif;font-variant-numeric:tabular-nums;color:var(--body)}",
  // ツールの行: 送り手の印（通と同じ 36px の欄）、道具、引数、時刻。送り手が変わる行に丸、同じ送り手が続く行には、その色の細い縦の線（rep）
  ".tools{align-self:flex-start;width:100%;max-width:840px;margin-top:6px;font:12px/1.5 var(--mono);color:var(--body);overflow-wrap:anywhere}",
  ".tools div{display:grid;grid-template-columns:36px minmax(48px,max-content) minmax(0,1fr) auto;gap:0 8px;align-items:baseline;padding:2px 0}",
  ".tools .disc{width:18px;height:18px;margin-left:3px;font-size:10px}",
  ".tools .disc.ai{background:var(--body);border-radius:6px;font-size:8.5px;width:20px;margin-left:2px}",
  ".tools .disc.rep,.tools .disc.ai.rep{opacity:.45;width:2px;height:18px;border-radius:1px;font-size:0;margin-left:11px}",
  ".tools .tn{color:var(--strong);font-weight:500;font-size:11.5px}",
  ".tools .arg{overflow-wrap:anywhere}",
  ".tools .dir{color:var(--faint);font-size:11.5px}",
  ".tools .base{display:inline-block;max-width:100%;color:var(--strong);font-weight:600}",
  ".tools .at{padding-right:16px;color:var(--faint);font:11px/1.6 system-ui,sans-serif;font-variant-numeric:tabular-nums}",
  ".lull{align-self:flex-start;margin-top:8px;padding:0 0 0 36px;font-size:11.5px;color:var(--faint);font-variant-numeric:tabular-nums}",
  ".lull.live{color:var(--body)}",
  ".round{align-self:stretch;margin-top:14px;font-size:11px;font-weight:800;letter-spacing:1px;color:var(--muted);border-top:2px solid var(--line);padding-top:4px;text-transform:uppercase}",
  ".err{align-self:stretch;margin-top:10px;font:12px/1.5 var(--mono);white-space:pre-wrap;color:#b91c1c;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:6px 10px;overflow-wrap:anywhere}",
  ".notice{align-self:stretch;margin-top:10px;font-size:12px;color:var(--warn);background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:5px 10px;overflow-wrap:anywhere;white-space:pre-wrap}",
  // 見せているステップに、まだ何も出ていないとき
  '#thread:empty::before{content:"Nothing from this step yet.";color:var(--faint);font-size:12.5px;text-align:center;margin-top:30px}',
  // 下: 再生の操作と帯。選んだボタン（速さ、Follow）は薄い藍にする
  "footer{background:#fff;border-top:1px solid var(--line);padding:9px 20px 11px;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:14px;align-items:center}",
  // 窓が 760px 以下では、時刻の帯を、下の帯の 1 行目に全部の幅で置く
  "@media (max-width:760px){footer{grid-template-columns:auto minmax(0,1fr);row-gap:8px}#lanes{grid-column:1/-1;grid-row:1}footer>.ctl:last-child{justify-self:end}}",
  "button.b{font:inherit;font-size:12px;font-weight:700;border:1px solid var(--line);background:#fff;color:var(--strong);border-radius:8px;padding:5px 10px;cursor:pointer;white-space:nowrap}",
  "button.b:hover{background:var(--soft)}",
  "button.b.on{background:#eef2ff;color:#4338ca;border-color:#c7d2fe}",
  "button.b:disabled{opacity:.4;cursor:default}",
  // Follow のまま、読み手が上へ戻して止めている間は、琥珀の点を付けて、追っている間と分ける
  "button.b.paused{color:#92400e;border-color:#fcd34d}",
  'button.b.paused::before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:#f59e0b;margin-right:6px;vertical-align:1px}',
  "#play{width:84px;background:var(--accent)!important;color:#fff!important;border-color:var(--accent)!important}",
  ".ctl{display:flex;gap:6px;align-items:center}",
  "#clock{font-size:12px;font-variant-numeric:tabular-nums;color:var(--muted);min-width:92px;text-align:right}",
  "#lanes{position:relative;height:46px;cursor:pointer;border-radius:8px;background:var(--bg);border:1px solid var(--line);overflow:hidden}",
  "#lanes .bar{position:absolute;height:3px;border-radius:2px;background:var(--faint)}",
  "#lanes .bar.sel{background:var(--accent);height:4px}",
  // 縮めた間の印: 点線。長さは、マウスを乗せると説明（title）で出る。乗せやすいように、線の左右 4px も印に含める
  "#lanes .gap{position:absolute;top:0;bottom:0;width:9px;margin-left:-4px}",
  '#lanes .gap::before{content:"";position:absolute;top:0;bottom:0;left:4px;border-left:1px dashed #cbd5e1}',
  "#past{position:absolute;top:0;bottom:0;left:0;background:rgba(79,70,229,.07)}",
  "#headline{position:absolute;top:0;bottom:0;width:2px;background:var(--accent);box-shadow:0 0 6px rgba(79,70,229,.6)}",
].join("\n");
