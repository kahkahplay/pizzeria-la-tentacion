const ORIGINS=["https://kahkahplay.github.io","http://localhost:8080"];
const MAX_TRIES=5, LOCK=900, TTL=2*3600;
function cors(req){const o=req.headers.get("Origin")||"";return {"Access-Control-Allow-Origin":ORIGINS.includes(o)?o:ORIGINS[0],"Access-Control-Allow-Methods":"GET,POST,PUT,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization","Vary":"Origin"};}
const j=(req,b,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...cors(req)}});
const enc=new TextEncoder();
const b64=a=>btoa(String.fromCharCode(...new Uint8Array(a)));
const ub64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function pbkdf2(pw,salt){const k=await crypto.subtle.importKey("raw",enc.encode(pw),"PBKDF2",false,["deriveBits"]);return b64(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt,iterations:100000},k,256));}
async function hmac(secret,msg){const k=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return b64(await crypto.subtle.sign("HMAC",k,enc.encode(msg))).replace(/[+/=]/g,c=>({"+":"-","/":"_","=":""}[c]));}
function eq(a,b){if(a.length!==b.length)return false;let r=0;for(let i=0;i<a.length;i++)r|=a.charCodeAt(i)^b.charCodeAt(i);return r===0;}
async function okToken(env,req){const t=(req.headers.get("Authorization")||"").replace("Bearer ","");const [p,s]=t.split(".");if(!p||!s)return false;if(!eq(await hmac(env.TOKEN_SECRET,p),s))return false;try{const d=JSON.parse(atob(p));return d.exp>Date.now()/1000;}catch{return false;}}
export default{async fetch(req,env){const u=new URL(req.url);
if(req.method==="OPTIONS")return new Response(null,{headers:cors(req)});
if(u.pathname==="/api/carta"&&req.method==="GET"){const v=await env.CARTA.get("carta");return v?new Response(v,{headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...cors(req)}}):j(req,{vacia:true},404);}
if(u.pathname==="/api/login"&&req.method==="POST"){const ip=req.headers.get("CF-Connecting-IP")||"x";const fk="fail:"+ip;const n=parseInt(await env.CARTA.get(fk)||"0");if(n>=MAX_TRIES)return j(req,{error:"Demasiados intentos. Espera 15 minutos."},429);
let b={};try{b=await req.json();}catch{}const [salt,hash]=env.PASS_HASH.split(":");const h=await pbkdf2(String(b.password||""),ub64(salt));
if(String(b.usuario||"")===env.ADMIN_USER&&eq(h,hash)){await env.CARTA.delete(fk);const p=btoa(JSON.stringify({u:env.ADMIN_USER,exp:Math.floor(Date.now()/1000)+TTL}));return j(req,{token:p+"."+await hmac(env.TOKEN_SECRET,p),expira:TTL});}
await env.CARTA.put(fk,String(n+1),{expirationTtl:LOCK});return j(req,{error:"Usuario o contraseña incorrectos.",restantes:MAX_TRIES-n-1},401);}
if(u.pathname==="/api/carta"&&req.method==="PUT"){if(!await okToken(env,req))return j(req,{error:"Sesión caducada. Vuelve a entrar."},401);const t=await req.text();if(t.length>200000)return j(req,{error:"Demasiado grande"},413);let d;try{d=JSON.parse(t);}catch{return j(req,{error:"JSON no válido"},400);}if(!d.local||!Array.isArray(d.categorias))return j(req,{error:"Formato no válido"},400);d.actualizado=new Date().toISOString();await env.CARTA.put("carta",JSON.stringify(d));return j(req,{ok:true,actualizado:d.actualizado});}
return j(req,{error:"No encontrado"},404);}};