// 流れの図の HTML 版の CSS。engine/figure/figure.ts が、HTML の style に埋める。1 行に 1 つの決まりを書く。
// 色（--strong など）と字体（--font）の変数は、figure.ts が stage.ts の ROOT（INK と FONT から作る）で渡す（SVG と同じ値を使うため）。
// 色は全部ページの側で決め、見る側の既定に任せない（頭の 2 行と、dialog の地）。VS Code のビューアは、暗いテーマのとき、ページの前に暗い画面の色（字、code、a、blockquote、kbd）を足し、地を透明にするため。
// CSS のファイルにしない訳: engine/ に置ける TypeScript 以外のファイルは、検査 code-is-typescript が名指しした物だけで、CSS は再生のページの殻（engine/replay/template/style.css）だけである。流れの図の CSS は、まだ .css に寄せていない（寄せるなら、検査の名指しを足し、figure.ts が読んで埋める）。
// TS の字の中なので、Biome の CSS の検査は、ここを見ない（作った HTML も git に入れないので、Biome は見ない）。
// 入れた日: 2026-12-10
// 外す条件: 流れの図（figure.ts）を外すとき。
export const STYLE = `
html{color-scheme:light;color:var(--strong);background:var(--bg)}
a,code,kbd,blockquote{color:inherit;background:none}
html,body{height:100%;overflow:hidden}
body{font-family:var(--font);margin:0;color:var(--strong)}
#stage{position:fixed;inset:0;overflow:hidden;cursor:grab;touch-action:none;user-select:none;background:radial-gradient(#eceff3 1px,transparent 1.5px) 0 0/24px 24px var(--bg)}
#stage.drag,#stage.drag *{cursor:grabbing}
#stage svg{position:absolute;left:0;top:0;transform-origin:0 0}
.top{position:fixed;z-index:1;left:0;right:0;top:0;display:flex;align-items:flex-end;padding:18px 28px 14px;background:#f8fafcd9;backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.top p{margin:0;font-size:10.5px;font-weight:700;letter-spacing:2.5px;color:var(--accent)}
.top h1{margin:2px 0 0;font-size:26px;font-weight:800;letter-spacing:-.5px}
.zoom{position:fixed;z-index:1;left:50%;bottom:20px;transform:translateX(-50%);display:flex;align-items:center;gap:4px;padding:4px;white-space:nowrap;background:#ffffffeb;backdrop-filter:blur(8px);border:1px solid var(--line);border-radius:999px;box-shadow:0 8px 24px #0f172a1f}
.zoom span{padding:0 14px 0 12px;margin-left:4px;border-left:1px solid var(--line);color:var(--muted);font-size:12px}
.legend{margin:14px 0 0;color:var(--muted);font-size:12px}
@media (max-width:560px){.zoom span{display:none}}
.z{border:none;background:none;color:var(--body);font:inherit;font-weight:600;font-size:13px;min-width:32px;height:32px;padding:0 10px;border-radius:999px;cursor:pointer}
.z[data-zoom=one]{min-width:56px;font-variant-numeric:tabular-nums}
.edge{transition:opacity .12s}
svg.lit .edge{opacity:.22}
svg.lit .edge.on{opacity:1;stroke:var(--accent);stroke-width:1.75;marker-end:url(#ar-on)}
svg a{cursor:pointer;outline:none}
.card{transition:stroke .15s}
svg a:hover .card{stroke:var(--accent);stroke-width:1.5}
svg a:focus-visible .card{stroke:var(--accent);stroke-width:2.5}
dialog{width:min(740px,92vw);max-height:86vh;padding:0;overflow:hidden;border:1px solid var(--line);border-radius:18px;box-shadow:0 24px 64px #0f172a40;color:var(--strong);background:#fff}
dialog::backdrop{background:#0f172a59;backdrop-filter:blur(4px)}
dialog[open]{display:flex;flex-direction:column}
dialog header{flex:none;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 22px;background:#ffffffeb;backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
dialog header h2{margin:0;font-size:17px;font-weight:700}
dialog header small{margin-left:10px;padding:2px 8px;border-radius:6px;background:var(--soft);color:var(--muted);font-size:12px;font-weight:600}
dialog header form{display:flex;gap:6px}
.close{border:none;background:var(--soft);color:var(--muted);font-size:16px;width:32px;height:32px;border-radius:50%;cursor:pointer}
.z:hover{background:var(--soft)}
.close:hover{background:var(--line);color:var(--strong)}
.close:focus{outline:none}
.close:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
dialog section{overflow:auto;padding:6px 24px 24px}
dialog h3{font-size:12px;font-weight:700;letter-spacing:.3px;color:var(--muted);margin:22px 0 10px}
dialog section:focus{outline:none}
.text+h3{padding-top:20px;border-top:1px solid var(--line)}
.text{white-space:pre-wrap;font:14px/1.85 var(--font);color:var(--body)}
.part{margin:0 -12px;padding:8px 12px;border-radius:8px;background:color-mix(in srgb,var(--c) 4%,transparent)}
.part.own{background:none}
.part:hover{background:color-mix(in srgb,var(--c) 7%,transparent)}
.tag{float:right;margin-left:12px;color:var(--d);opacity:.55;transition:opacity .15s;font:500 11.5px/2 var(--font);white-space:normal;user-select:none}
.part:hover .tag{opacity:1}
mark{background:#fef3c7;color:#92400e;border-radius:5px;padding:1px 5px;font:12.5px ui-monospace,'SF Mono',Menlo,monospace}
`;
