export type HtmlWidgetPresetId =
  | "flow-player"
  | "quorum-calc"
  | "workflow-review"
  | "ui-prototype"
  | "blank";

export interface HtmlWidgetPreset {
  id: HtmlWidgetPresetId;
  label: string;
  badge: string;
  astrolabRef: string;
  description: string;
  html: string;
}

const SANDBOX_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: https:; font-src data:;";

/**
 * Wraps any user/agent HTML fragment (or full HTML document) with a strict
 * Content-Security-Policy meta tag so sandboxed iframes can execute inline UI
 * scripts without network egress, cookies, or parent-origin access.
 */
export function buildSandboxedSrcDoc(rawHtml: string): string {
  const cspTag = `<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}">`;
  const trimmed = (rawHtml || "").trim();

  if (/<head[\s>]/i.test(trimmed)) {
    return trimmed.replace(/<head([^>]*)>/i, `<head$1>\n<meta charset="utf-8">\n${cspTag}`);
  }
  if (/<html[\s>]/i.test(trimmed)) {
    return trimmed.replace(
      /<html([^>]*)>/i,
      `<html$1>\n<head><meta charset="utf-8">${cspTag}</head>`,
    );
  }

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
${cspTag}
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  *{box-sizing:border-box}
  body{
    margin:0;
    padding:12px;
    font-family:Inter,system-ui,-apple-system,"Noto Sans Thai",sans-serif;
    font-size:13px;
    line-height:1.45;
    color:#0f172a;
    background:#ffffff;
  }
</style>
</head>
<body>
${trimmed}
</body>
</html>`;
}

export const HTML_WIDGET_PRESETS: readonly HtmlWidgetPreset[] = [
  {
    id: "flow-player",
    label: "Flow Player",
    badge: "RETRY",
    astrolabRef: "astrolab-architecture/02_retry",
    description: "Animated 5-step timeout & Idempotency-Key replay walkthrough.",
    html: `<style>
  .wrap{display:flex;flex-direction:column;gap:10px}
  .top{display:flex;justify-content:space-between;align-items:center}
  .badge{font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe}
  .steps{display:grid;grid-template-columns:repeat(5,1fr);gap:4px}
  .bar{height:6px;border-radius:999px;background:#e2e8f0;transition:background .2s}
  .bar.done{background:#10b981}
  .bar.warn{background:#f59e0b}
  .bar.active{background:#2563eb}
  .stage{border:1px solid #cbd5e1;border-radius:10px;padding:12px;background:#f8fafc;min-height:92px}
  .hop{font-size:11px;font-weight:700;color:#2563eb;margin-bottom:3px;text-transform:uppercase;letter-spacing:.04em}
  .msg{font-size:13px;font-weight:700;color:#0f172a;margin-bottom:4px}
  .sub{font-size:12px;color:#475569}
  .btns{display:flex;gap:6px}
  button{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:7px;padding:6px 11px;font-size:12px;font-weight:600;cursor:pointer}
  button.primary{background:#2563eb;border-color:#2563eb;color:#fff}
  button:hover{filter:brightness(.96)}
</style>
<div class="wrap">
  <div class="top">
    <strong>Timeout &amp; Safe Retry</strong>
    <span class="badge" id="stepNum">Step 1 / 5</span>
  </div>
  <div class="steps" id="bars"></div>
  <div class="stage">
    <div class="hop" id="hop"></div>
    <div class="msg" id="msg"></div>
    <div class="sub" id="sub"></div>
  </div>
  <div class="btns">
    <button class="primary" id="playBtn">▶ Play</button>
    <button id="nextBtn">Next →</button>
    <button id="resetBtn">↻ Reset</button>
  </div>
</div>
<script>
const data = [
  { hop:"Client → Edge", msg:"POST /orders + Idempotency-Key: k-92", sub:"Caller attaches a unique intent key before sending.", cls:"active" },
  { hop:"Gateway → Service", msg:"Validated & forwarded (820ms budget)", sub:"Single retry owner assigned; remaining deadline propagated.", cls:"active" },
  { hop:"Service → Primary DB", msg:"ACID commit succeeded (order #4018)", sub:"Order row and idempotency key k-92 written in same Tx.", cls:"done" },
  { hop:"Edge → Client", msg:"Timeout! Response dropped in flight", sub:"Unknown outcome — DO NOT create a duplicate POST!", cls:"warn" },
  { hop:"Safe Retry (k-92)", msg:"Replays cached 200 OK (#4018)", sub:"Zero double charge; idempotency ledger returned original receipt.", cls:"done" }
];
let idx = 0, timer = null;
const bars = document.getElementById("bars");
data.forEach((_, i) => { const d = document.createElement("div"); d.className="bar"; bars.appendChild(d); });
function render() {
  const s = data[idx];
  document.getElementById("stepNum").textContent = "Step " + (idx+1) + " / " + data.length;
  document.getElementById("hop").textContent = s.hop;
  document.getElementById("msg").textContent = s.msg;
  document.getElementById("sub").textContent = s.sub;
  [...bars.children].forEach((b, i) => {
    b.className = "bar " + (i < idx ? data[i].cls : i === idx ? s.cls : "");
  });
}
function stop() { if (timer) { clearInterval(timer); timer = null; } document.getElementById("playBtn").textContent = "▶ Play"; }
document.getElementById("playBtn").onclick = () => {
  if (timer) return stop();
  document.getElementById("playBtn").textContent = "⏸ Pause";
  if (idx === data.length - 1) idx = 0;
  render();
  timer = setInterval(() => {
    if (idx < data.length - 1) { idx++; render(); } else { stop(); }
  }, 1400);
};
document.getElementById("nextBtn").onclick = () => { stop(); idx = (idx + 1) % data.length; render(); };
document.getElementById("resetBtn").onclick = () => { stop(); idx = 0; render(); };
render();
</script>`,
  },
  {
    id: "quorum-calc",
    label: "Quorum Calc",
    badge: "QUORUM",
    astrolabRef: "astrolab-architecture/06_quorums",
    description: "Interactive N/R/W replica overlap and fault-tolerance calculator.",
    html: `<style>
  .card{display:flex;flex-direction:column;gap:9px}
  .row{display:grid;grid-template-columns:64px 1fr 28px;gap:8px;align-items:center;font-size:12px}
  input[type=range]{width:100%;accent-color:#2563eb}
  .res{padding:10px;border-radius:10px;border:1px solid #a7f3d0;background:#ecfdf5}
  .res.stale{border-color:#fde68a;background:#fffbeb}
  .title{font-weight:700;font-size:13px;margin-bottom:4px}
  .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:6px}
  .kpi{background:#fff;border:1px solid #e2e8f0;border-radius:7px;padding:6px;text-align:center}
  .kpi b{display:block;font-size:16px;color:#0f172a}
  .kpi span{font-size:10px;color:#64748b}
</style>
<div class="card">
  <strong>Replica Quorum Calculator</strong>
  <div class="row"><span>Nodes N</span><input id="n" type="range" min="3" max="9" value="5"><b id="nv">5</b></div>
  <div class="row"><span>Read R</span><input id="r" type="range" min="1" max="5" value="3"><b id="rv">3</b></div>
  <div class="row"><span>Write W</span><input id="w" type="range" min="1" max="5" value="3"><b id="wv">3</b></div>
  <div class="res" id="res">
    <div class="title" id="status"></div>
    <div class="grid">
      <div class="kpi"><b id="ov">1</b><span>Overlap (R+W-N)</span></div>
      <div class="kpi"><b id="rf">2</b><span>Read fails OK</span></div>
      <div class="kpi"><b id="wf">2</b><span>Write fails OK</span></div>
    </div>
  </div>
</div>
<script>
const nEl=document.getElementById("n"),rEl=document.getElementById("r"),wEl=document.getElementById("w");
function calc(){
  const n=+nEl.value;
  rEl.max=n; wEl.max=n;
  if(+rEl.value>n) rEl.value=n;
  if(+wEl.value>n) wEl.value=n;
  const r=+rEl.value, w=+wEl.value, ov=r+w-n;
  document.getElementById("nv").textContent=n;
  document.getElementById("rv").textContent=r;
  document.getElementById("wv").textContent=w;
  document.getElementById("ov").textContent=Math.max(0,ov);
  document.getElementById("rf").textContent=n-r;
  document.getElementById("wf").textContent=n-w;
  const box=document.getElementById("res"), st=document.getElementById("status");
  if(ov>0){ box.className="res"; st.textContent="✓ Strong overlap ("+ov+" witness node"+(ov>1?"s":"")+")"; }
  else { box.className="res stale"; st.textContent="⚠ Stale read risk (R + W ≤ N)"; }
}
[nEl,rEl,wEl].forEach(el=>el.oninput=calc); calc();
</script>`,
  },
  {
    id: "workflow-review",
    label: "Decision Card",
    badge: "UX",
    astrolabRef: "astrolab-workflow-ui",
    description: "Interactive 'wrong answer with right total' exception review card.",
    html: `<style>
  .box{display:flex;flex-direction:column;gap:8px}
  .head{display:flex;justify-content:space-between;align-items:center}
  .total{font-size:12px;font-weight:700;padding:3px 8px;border-radius:999px;background:#f1f5f9}
  .list{display:flex;flex-direction:column;gap:5px}
  .row{display:flex;justify-content:space-between;align-items:center;padding:7px 9px;border:1px solid #e2e8f0;border-radius:8px;font-size:12px}
  .row.bad{border-color:#fca5a5;background:#fef2f2}
  .row.ok{border-color:#a7f3d0;background:#ecfdf5}
  button{border:1px solid #2563eb;background:#2563eb;color:#fff;border-radius:7px;padding:6px 10px;font-size:12px;font-weight:600;cursor:pointer}
  .note{font-size:11.5px;color:#475569}
</style>
<div class="box">
  <div class="head"><strong>Dispatch Check</strong><span class="total">Ready: 7 / 10</span></div>
  <div class="list" id="list"></div>
  <button id="swapBtn">Swap Case #4 ↔ Spare #8</button>
  <div class="note" id="note"></div>
</div>
<script>
let swapped=false;
function render(){
  const l=document.getElementById("list");
  l.innerHTML = swapped
    ? '<div class="row bad"><span>Case #4 (Unlabeled)</span><b>→ Sent to Depot ⚠</b></div><div class="row bad"><span>Spare #8 (Labeled)</span><b>→ Held on Bench ⚠</b></div>'
    : '<div class="row ok"><span>Case #4 (Unlabeled)</span><b>→ Held for Review ✓</b></div><div class="row ok"><span>Spare #8 (Labeled)</span><b>→ Ready to Issue ✓</b></div>';
  document.getElementById("note").textContent = swapped
    ? "Count is STILL 7/10 — yet BOTH actions are wrong! Check item identity, not totals alone."
    : "Baseline verified: item identities match obligations.";
  document.getElementById("swapBtn").textContent = swapped ? "Restore Correct Match" : "Swap Case #4 ↔ Spare #8";
}
document.getElementById("swapBtn").onclick=()=>{swapped=!swapped;render();};
render();
</script>`,
  },
  {
    id: "ui-prototype",
    label: "UI Prototype",
    badge: "HTML",
    astrolabRef: "Glass Stage / UX",
    description: "Interactive light/dark theme toggle & pill state preview.",
    html: `<style>
  :root{--bg:#f8fafc;--card:#fff;--ink:#0f172a;--sub:#475569;--line:#cbd5e1;--acc:#2563eb}
  body.dark{--bg:#0f172a;--card:#1e293b;--ink:#f8fafc;--sub:#94a3b8;--line:#334155;--acc:#60a5fa}
  body{background:var(--bg);color:var(--ink);transition:background .15s,color .15s}
  .shell{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:9px}
  .row{display:flex;justify-content:space-between;align-items:center}
  .pills{display:flex;gap:5px;flex-wrap:wrap}
  .pill{padding:4px 9px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--sub);font-size:11.5px;cursor:pointer}
  .pill.on{background:var(--acc);border-color:var(--acc);color:#fff;font-weight:700}
  .toggle{border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:7px;padding:4px 8px;font-size:11.5px;cursor:pointer}
</style>
<div class="shell">
  <div class="row"><strong>Mini UI Preview</strong><button class="toggle" id="tBtn">🌙 Dark</button></div>
  <div style="font-size:12px;color:var(--sub)">Test interactive states directly inside Frameboard:</div>
  <div class="pills" id="pills"></div>
  <div id="out" style="font-size:12px;font-weight:600">Selected: Draft · 0 approvals</div>
</div>
<script>
const states=["Draft","Review","Approved"]; let cur=0, dark=false, hits=0;
const p=document.getElementById("pills");
function draw(){
  p.innerHTML="";
  states.forEach((s,i)=>{
    const b=document.createElement("button");
    b.className="pill"+(i===cur?" on":"");
    b.textContent=s;
    b.onclick=()=>{cur=i;hits++;draw();};
    p.appendChild(b);
  });
  document.getElementById("out").textContent="Selected: "+states[cur]+" · "+hits+" state change"+(hits===1?"":"s");
}
document.getElementById("tBtn").onclick=()=>{
  dark=!dark; document.body.className=dark?"dark":"";
  document.getElementById("tBtn").textContent=dark?"☀ Light":"🌙 Dark";
};
draw();
</script>`,
  },
  {
    id: "blank",
    label: "Blank HTML",
    badge: "CUSTOM",
    astrolabRef: "custom",
    description: "Minimal sandboxed HTML/CSS/JS starter with a live button.",
    html: `<style>
  .box{display:flex;flex-direction:column;gap:8px;align-items:flex-start}
  button{background:#2563eb;color:#fff;border:none;border-radius:7px;padding:7px 12px;font-weight:600;cursor:pointer}
</style>
<div class="box">
  <strong>Custom Interactive HTML</strong>
  <div style="color:#475569;font-size:12px">Click &lt;/&gt; Code to edit HTML, CSS, or JS safely inside the sandbox.</div>
  <button id="btn">Clicked 0 times</button>
</div>
<script>
let c=0;
document.getElementById("btn").onclick=(e)=>{c++;e.target.textContent="Clicked "+c+" time"+(c===1?"":"s");};
</script>`,
  },
] as const;

export function getHtmlWidgetPreset(id?: string): HtmlWidgetPreset {
  return HTML_WIDGET_PRESETS.find((p) => p.id === id) ?? HTML_WIDGET_PRESETS[0];
}
