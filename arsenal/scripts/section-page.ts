// 分野の地図（1 つの観点で切った断面。INPUTS_MAP のパスのファイル。形は place-items の頭のコメント）を、人が答え合わせをする 1 枚の HTML にする。
// ページは、行と区分の格子で、マスの項目を押すと、その項目の抜き書き（出どころの種類、書き手、日付、URL）が開く。外した項目は、畳んだ一覧で見せる。
// ページは 1 ファイルで完結する（外のファイルも、外のスクリプトも読まない）。地図は、ページの中の JSON の札に入れ、ページの中のスクリプトが描く。
// 地図の字は、HTML として解釈させない（JSON の札の中では < を < にし、描くときは textContent で入れる）。地図の字は、web のページから写した信用できない字を含むため。
// 返す物: html（書いたページのパス）と map（読んだ地図そのもの）。ページは実行ごとのフォルダ（ARTIFACTS_DIR）に書く（開発ルールの「値の渡し方は、型を付けた JSON とファイルの 2 通りにする」）。
import { readRunFile, writeRunText } from "./run-file";

function fail(why: string): never {
  throw new Error(`section-page: ${why}`);
}
const STYLE = `body{font:14px/1.5 system-ui,sans-serif;margin:16px;color:#1b1f24}
h1{font-size:18px;margin:0 0 4px}.meta{color:#57606a;margin:0 0 12px}
table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{border:1px solid #d0d7de;padding:6px;vertical-align:top}
th{background:#f6f8fa;text-align:left}td button{display:block;width:100%;text-align:left;margin:2px 0;padding:3px 6px;border:1px solid #d0d7de;border-radius:4px;background:#fff;cursor:pointer}
td button[aria-pressed=true]{background:#ddf4ff;border-color:#0969da}#detail{margin-top:12px;border:1px solid #d0d7de;padding:8px 12px;border-radius:6px}
blockquote{margin:6px 0;padding:4px 10px;border-left:3px solid #d0d7de;color:#24292f}.kind{font-weight:600}`;
// ページの中で動くスクリプト。地図の札を読み、格子と、押した項目の抜き書きを描く。
const SCRIPT = `const map=JSON.parse(document.getElementById("map").textContent);
const COLS=[["product","Product (汎用品)"],["parts","Parts (部品・組み立ては各社)"],["own","Own (各社が自前)"],["unplaced","Unplaced (出どころが言わない)"]];
const el=(tag,text,attrs={})=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;for(const[k,v]of Object.entries(attrs))e.setAttribute(k,v);return e;};
document.getElementById("title").textContent=map.field;
document.getElementById("meta").textContent="viewpoint: "+map.viewpoint+" / made: "+map.made+" / items: "+map.items.length+" / dropped: "+map.dropped.length+" / unchecked excerpts: "+map.unchecked+" / sources from search: "+map.sources.searched+", from memory: "+map.sources.remembered+" (candidates "+map.sources.candidates+")";
document.getElementById("scope").textContent=map.scope;
const table=document.getElementById("grid");const head=el("tr");head.append(el("th","Row"));for(const[,label]of COLS)head.append(el("th",label));table.append(head);
const detail=document.getElementById("detail");
const show=(id,button)=>{for(const b of document.querySelectorAll("td button"))b.setAttribute("aria-pressed","false");button.setAttribute("aria-pressed","true");
const item=map.items.find((i)=>i.id===id);detail.replaceChildren(el("h2",item.name),el("p",item.column+" / phase: "+item.phase+(item.condition?" / condition: "+item.condition:"")));
for(const x of item.excerpts){const p=el("p");p.append(el("span",x.kind,{class:"kind"}),document.createTextNode(" / "+x.owner+(x.published?" / "+x.published:"")+" / "+(x.searched?"search":"memory")+" / "));
const a=el("a",x.url,{href:/^https:\\/\\//.test(x.url)?x.url:"#",target:"_blank",rel:"noopener noreferrer"});p.append(a);detail.append(p,el("blockquote",x.excerpt));}};
for(const r of map.grid){const tr=el("tr");tr.append(el("th",r.name));for(const[key]of COLS){const td=el("td");for(const i of r.cells[key]){const b=el("button",i.name,{type:"button","aria-pressed":"false"});b.addEventListener("click",()=>show(i.id,b));td.append(b);}tr.append(td);}table.append(tr);}
const dropped=document.getElementById("dropped");for(const d of map.dropped){dropped.append(el("li",d.name+": "+d.reasons.map((r)=>r.excerpt+" "+r.why).join("; ")));}`;
export function page(map: unknown): string {
  const data = JSON.stringify(map).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><title>map</title><style>${STYLE}</style></head>
<body><h1 id="title"></h1><p class="meta" id="meta"></p><p class="meta" id="scope"></p>
<table id="grid"></table><section id="detail"><p>マスの項目を押すと、抜き書きと出どころが開く。</p></section>
<details><summary>外した項目</summary><ul id="dropped"></ul></details>
<script type="application/json" id="map">${data}</script><script>${SCRIPT}</script></body></html>
`;
}

if (import.meta.main) {
  const map = readRunFile(process.env.INPUTS_MAP || fail("INPUTS_MAP is not set."));
  const html = writeRunText("section-page", "section.html", page(map));
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ html, map }));
}
