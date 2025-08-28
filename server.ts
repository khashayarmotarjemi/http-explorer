// server.ts
import express, { Request, Response } from "express";

const app = express();
let clients: Response[] = [];
let store: any[] = [];

app.use(express.json(), express.urlencoded({ extended: true }));

const readRaw = (req: Request) => new Promise<string>(r => { let s=""; req.setEncoding("utf8"); req.on("data",c=>s+=c); req.on("end",()=>r(s)); });
const send = (t:string,p:any)=>clients.forEach(c=>c.write(`data:${JSON.stringify({type:t,...p})}\n\n`));

app.get("/data", (_q,r)=>r.json(store));
app.get("/events", (q,r)=>{ r.writeHead(200,{"Content-Type":"text/event-stream","Cache-Control":"no-cache","Connection":"keep-alive"}); clients.push(r); q.on("close",()=>clients=clients.filter(x=>x!==r)); });
app.post("/clear", (_q,r)=>{ store=[]; send("clear",{}); r.end("ok"); });

app.get("/", (_q,r)=>r.send(`<!doctype html><meta charset=utf-8><title>HTTP Explorer</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#fff;color:#222;font:15px/1.5 ui-sans-serif,system-ui}
header{position:sticky;top:0;background:#fff;border-bottom:1px solid #eee;display:flex;gap:.8rem;align-items:center;justify-content:space-between;padding:.9rem 1.1rem}
h1{margin:0;font:600 16px}button{border:1px solid #ddd;background:#fafafa;border-radius:10px;padding:.45rem .7rem;cursor:pointer}
button:hover{box-shadow:0 2px 10px rgba(0,0,0,.06)}
.wrap{max-width:1100px;margin:1.1rem auto;padding:0 1rem}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px}
.card{background:#f6f6f7;border:1px solid #e8e8e9;border-radius:14px;box-shadow:0 6px 18px rgba(0,0,0,.06);overflow:hidden;animation:pop .28s ease-out}
@keyframes pop{0%{transform:translateY(-6px) scale(.98);opacity:0}100%{transform:none;opacity:1}}
.card>header{display:flex;align-items:center;justify-content:space-between;padding:.7rem .9rem;background:#f1f1f2}
.tag{font:600 11px;padding:.15rem .45rem;border-radius:.4rem;border:1px solid currentColor;background:#fff}
pre{margin:0;padding:.8rem 1rem;overflow:auto;max-height:40vh;background:#fcfcfc}
.kv{display:grid;grid-template-columns:120px 1fr;gap:.25rem .8rem;padding:.6rem .9rem;border-top:1px solid #ececec}
.k{color:#666}.v{color:#111;word-break:break-all}
footer{padding:.6rem .9rem;border-top:1px solid #ececec;color:#777;font-size:12px}
</style>
<header><h1>HTTP Explorer</h1><div><button id=clear>Clear</button></div></header>
<div class=wrap><div id=stats class=grid></div><div id=list class=grid></div></div>
<script>
function esc(s){return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]))}
function color(m){return({GET:"#A6E22E",POST:"#FD971F",PUT:"#66D9EF",DELETE:"#F92672",PATCH:"#AE81FF",HEAD:"#AE81FF",OPTIONS:"#E6DB74"})[m]||"#333"}
const fmt=t=>new Date(t).toLocaleString(), kv=(k,v)=>'<div class=k>'+k+'</div><div class=v>'+v+'</div>';
function card(x){
  const q=Object.keys(x.query||{}).length?('?'+new URLSearchParams(x.query).toString()):'';
  const c=color(x.method);
  return '<section class=card>'
   +'<header><div><div style="display:flex;align-items:center;gap:.45rem">'
   +'<span class=tag style="color:'+c+';border-color:'+c+'">'+x.method+'</span>'
   +'<span class=tag>'+x.http+'/'+x.protocol.toUpperCase()+'</span>'
   +'<span class=tag>'+x.ip+'</span></div>'
   +'<div style="color:#444;margin-top:.3rem">'+esc(x.path+q)+'</div></div>'
   +'<div style="color:#777">'+fmt(x.time)+'</div></header>'
   +'<div class=kv>'
   +kv('Host',esc(x.headers?.host||'-'))+kv('UA',esc(x.headers?.["user-agent"]||'-'))
   +kv('CT',esc(x.headers?.["content-type"]||'-'))+kv('Len',esc(x.headers?.["content-length"]||'-'))
   +kv('Ref',esc((x.headers?.referer||x.headers?.referrer)||'-'))+kv('Cookie',esc(x.headers?.cookie||'-'))
   +'</div>'
   +'<footer>Body</footer><pre>'+esc(x.body?JSON.stringify(x.body,null,2):(x.raw||"(no body)"))+'</pre>'
   +'<footer>Headers</footer><pre>'+esc(JSON.stringify(x.headers,null,2))+'</pre>'
   +'</section>';
}
function render(a){
  const L=document.getElementById('list'),S=document.getElementById('stats');
  L.innerHTML=a.slice().reverse().map(card).join('');
  const m=a.reduce((o,x)=>(o[x.method]=(o[x.method]||0)+1,o),{}), t=a.length;
  S.innerHTML='<section class=card><header><b>Totals</b></header><div class=kv>'+kv('Requests',String(t))+Object.entries(m).map(([k,v])=>kv(k,String(v))).join('')+'</div></section>';
}
let data=[]; document.getElementById('clear').onclick=()=>fetch('/clear',{method:'POST'});
fetch('/data').then(r=>r.json()).then(a=>{data=a;render(data)});
const s=new EventSource('/events'); s.onmessage=e=>{const m=JSON.parse(e.data); if(m.type==='clear'){data=[];render(data)} else if(m.type==='add'){data.push(m.item);render(data)}};
</script>`));

const handleAny = async (req: Request, res: Response) => {
  const raw = (req as any).readableEnded ? "" : await readRaw(req);
  let body:any = (req as any).body && Object.keys((req as any).body).length ? (req as any).body : undefined;
  if (!body && raw) { try { body = JSON.parse(raw); } catch {} }
  const item = { time:Date.now(), method:req.method, path:req.path, url:req.url, query:req.query, ip:(req.headers["x-forwarded-for"] as string)?.split(",")[0]||req.ip, protocol:req.protocol, http:"HTTP/"+req.httpVersion, headers:req.headers, body, raw:!body?raw:undefined };
  store.push(item); send("add",{item}); res.type("text/plain").end("ok");
};

app.use((req,res,next)=>(
  (req.method==="GET" && req.path==="/") || req.path==="/data" || req.path==="/events" || (req.method==="POST" && req.path==="/clear")
) ? next() : handleAny(req,res));

app.listen(3000);
