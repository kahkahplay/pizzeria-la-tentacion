const API="https://pizzeria-la-tentacion-api.kk-digital-studio.workers.dev";
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const eur=n=>Number(n).toFixed(2).replace(".",",")+" €";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm=s=>String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
let D,cat="todas";
async function cargar(){try{const r=await fetch(API+"/api/carta",{cache:"no-store"});if(r.ok){const d=await r.json();if(d.categorias)return d;}}catch(e){}return (await fetch("data/carta.json")).json();}
function estado(L){const now=new Date(new Date().toLocaleString("en-US",{timeZone:"Europe/Madrid"}));const d=now.getDay(),h=now.getHours()+now.getMinutes()/60;const cerr=L.diasCerrado||[1];const e=$("#estado");
const ab=String(L.apertura).padStart(2,"0")+":00";
if(cerr.includes(d)){e.textContent="Cerrado hoy lunes · Abre mañana a las "+ab;e.className="estado cerrado";}
else if(h>=L.apertura&&h<L.cierre){e.textContent="● Abierto ahora · hasta las 00:00";e.className="estado abierto";}
else{e.textContent="Cerrado ahora · Abre a las "+ab;e.className="estado cerrado";}}
function local(L){const tel="+"+String(L.whatsapp).replace(/\D/g,"").replace(/^(?!34)/,"34");const telL="tel:+34"+String(L.telefono).replace(/\D/g,"").replace(/^34(?=\d{9}$)/,"");
const wa="https://wa.me/"+String(L.whatsapp).replace(/\D/g,"")+"?text="+encodeURIComponent("Hola "+L.nombre+", quiero hacer un pedido");
$$("[data-llamar]").forEach(a=>a.href=telL);$$("[data-wa]").forEach(a=>a.href=wa);
$$("[data-k]").forEach(el=>el.textContent=L[el.dataset.k]);$("#tel").textContent=L.telefono;$("#horario").textContent=L.horario;$("#direccion").textContent=L.direccion;
$("#mapa").href="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(L.nombre+" "+L.direccion);
$("#extra").textContent="Por cada ingrediente extra: "+eur(L.extraMediana)+" en medianas y "+eur(L.extraFamiliar)+" en familiares";
const av=$("#aviso");if(L.aviso){av.textContent=L.aviso;av.hidden=false;}else av.hidden=true;estado(L);}
function tabs(){const cs=D.categorias.filter(c=>!c.oculto);$("#tabs").innerHTML=[{id:"todas",t:"Todo"},...cs].map(c=>'<button class="tab'+(c.id===cat?" on":"")+'" data-c="'+c.id+'">'+esc(c.t)+'</button>').join("");}
function pinta(){const q=norm($("#q").value.trim());let n=0;
$("#lista").innerHTML=D.categorias.filter(c=>!c.oculto&&(cat==="todas"||c.id===cat)).map(c=>{const its=c.items.filter(i=>!i.oculto&&(!q||norm(i.n+" "+i.d).includes(q)));if(!its.length)return"";n+=its.length;const pz=c.tipo==="pizza";
return '<section class="cat" data-cat="'+c.id+'"><div class="cat-head"><h3>'+esc(c.t)+'</h3></div>'+(pz?'<div class="cols"><span>Mediana</span><span>Familiar</span></div>':'')+'<div class="items">'+its.map(i=>'<article class="item"><div class="fl"><h4>'+esc(i.n)+'</h4><span class="puntos"></span>'+(pz?'<span class="pr">'+eur(i.m)+'</span><span class="pr">'+eur(i.f)+'</span>':'<span class="pr">'+eur(i.p)+'</span>')+'</div>'+(i.d?'<p>'+esc(i.d)+'</p>':'')+'</article>').join("")+'</div></section>';}).join("");$("#vacio").hidden=n>0;}
function modal(o){$("#modal").hidden=!o;}
document.addEventListener("click",e=>{const t=e.target.closest("[data-c]");if(t){cat=t.dataset.c;tabs();pinta();}
if(e.target.closest("[data-pedido]"))modal(true);if(e.target.closest(".cerrar")||e.target.id==="modal")modal(false);});
document.addEventListener("keydown",e=>{if(e.key==="Escape")modal(false);});
$("#q").addEventListener("input",()=>{if($("#q").value&&cat!=="todas"){cat="todas";tabs();}pinta();});
cargar().then(d=>{D=d;local(d.local);document.title=d.local.nombre+" · Puerto Lumbreras";tabs();pinta();setInterval(()=>estado(d.local),60000);});