const API = "https://pizzeria-la-tentacion-api.kk-digital-studio.workers.dev";
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const eur = n => Number(n || 0).toFixed(2).replace(".", ",") + " €";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const ETIQUETAS_DEF = [
  { id: "recomendada", nombre: "Recomendada", color: "#e8772e" },
  { id: "oferta", nombre: "Oferta", color: "#c82333" },
  { id: "mas-vendidas", nombre: "Más vendidas", color: "#d49b1a" },
  { id: "novedad", nombre: "Novedad", color: "#2b8a57" },
  { id: "picante", nombre: "Picante", color: "#d9381e" },
  { id: "vegetariana", nombre: "Vegetariana", color: "#3d9970" }
];

let D = null;
let cat = "todas";
let abiertas = new Set();

function normalizar(d) {
  d = d || {};
  d.local = Object.assign({ cerradoHoy: false, mensajeCerrado: "" }, d.local || {});
  d.preferencias = Object.assign({ categoriasDesplegables: false }, d.preferencias || {});
  if (!Array.isArray(d.etiquetas)) d.etiquetas = ETIQUETAS_DEF.map(x => ({ ...x }));
  d.categorias = (Array.isArray(d.categorias) ? d.categorias : []).map(c => ({
    ...c,
    oculto: !!c.oculto,
    items: (Array.isArray(c.items) ? c.items : []).map(i => ({
      ...i,
      oculto: !!i.oculto,
      agotadoHoy: !!i.agotadoHoy,
      etiquetas: Array.isArray(i.etiquetas) ? i.etiquetas : []
    }))
  }));
  return d;
}

async function cargar() {
  try {
    const r = await fetch(API + "/api/carta", { cache: "no-store" });
    if (r.ok) {
      const d = await r.json();
      if (d && Array.isArray(d.categorias)) return normalizar(d);
    }
  } catch (e) {}
  return normalizar(await (await fetch("data/carta.json", { cache: "no-store" })).json());
}

function mapaEtiquetas() {
  const m = new Map();
  for (const et of (D.etiquetas || [])) m.set(et.id, et);
  return m;
}

function itemsDeCategoria(c) {
  if (c.tipo !== "auto") {
    return (c.items || []).filter(i => !i.oculto).map(i => ({ ...i, _tipo: c.tipo === "pizza" ? "pizza" : "simple" }));
  }
  const res = [];
  const eid = c.etiquetaId;
  if (!eid) return res;
  for (const catOrig of D.categorias) {
    if (catOrig.oculto || catOrig.tipo === "auto") continue;
    for (const i of (catOrig.items || [])) {
      if (i.oculto) continue;
      if ((i.etiquetas || []).includes(eid)) {
        res.push({ ...i, _tipo: catOrig.tipo === "pizza" ? "pizza" : "simple" });
      }
    }
  }
  return res;
}

function categoriasVisibles() {
  return D.categorias.filter(c => {
    if (c.oculto) return false;
    if (c.tipo === "auto") return itemsDeCategoria(c).length > 0;
    return true;
  });
}

function estado(L) {
  const e = $("#estado");
  if (L.cerradoHoy) {
    const txt = (L.mensajeCerrado || "").trim();
    e.textContent = txt ? "● Cerrado · " + txt : "● Cerrado hoy";
    e.className = "estado cerrado";
    return;
  }
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Madrid" }));
  const d = now.getDay(), h = now.getHours() + now.getMinutes() / 60;
  const cerr = L.diasCerrado || [1];
  const ab = String(L.apertura).padStart(2, "0") + ":00";
  if (cerr.includes(d)) {
    e.textContent = "Cerrado hoy lunes · Abre mañana a las " + ab;
    e.className = "estado cerrado";
  } else if (h >= L.apertura && h < L.cierre) {
    e.textContent = "● Abierto ahora · hasta las 00:00";
    e.className = "estado abierto";
  } else {
    e.textContent = "Cerrado ahora · Abre a las " + ab;
    e.className = "estado cerrado";
  }
}

function pintarLocal(L) {
  const telL = "tel:+34" + String(L.telefono || "").replace(/\D/g, "").replace(/^34(?=\d{9}$)/, "");
  const wa = "https://wa.me/" + String(L.whatsapp || "").replace(/\D/g, "") + "?text=" + encodeURIComponent("Hola " + L.nombre + ", quiero hacer un pedido");
  $$("[data-llamar]").forEach(a => a.href = telL);
  $$("[data-wa]").forEach(a => a.href = wa);
  $$("[data-k]").forEach(el => el.textContent = L[el.dataset.k] ?? "");
  $("#tel").textContent = L.telefono || "";
  $("#horario").textContent = L.horario || "";
  $("#direccion").textContent = L.direccion || "";
  $("#mapa").href = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent((L.nombre || "") + " " + (L.direccion || ""));
  $("#extra").textContent = "Por cada ingrediente extra: " + eur(L.extraMediana) + " en medianas y " + eur(L.extraFamiliar) + " en familiares";

  // Aviso de Cerrado hoy / Vacaciones
  const avC = $("#avisoCerrado");
  const avM = $("#avisoModalCerrado");
  if (L.cerradoHoy) {
    const txt = (L.mensajeCerrado || "").trim() || "Cerrado hoy. Disculpa las molestias.";
    avC.textContent = "🔒 " + txt;
    avC.hidden = false;
    avM.textContent = "Aviso: ahora mismo estamos cerrados. " + txt;
    avM.hidden = false;
  } else {
    avC.hidden = true;
    avM.hidden = true;
  }

  // Aviso normal
  const av = $("#aviso");
  if (L.aviso && String(L.aviso).trim()) {
    av.textContent = L.aviso;
    av.hidden = false;
  } else {
    av.hidden = true;
  }

  estado(L);
}

function actualizarFlechasTabs() {
  const el = $("#tabs");
  const prev = $("#tabsPrev");
  const next = $("#tabsNext");
  if (!el || !prev || !next) return;
  const hayOverflow = el.scrollWidth > el.clientWidth + 2;
  prev.hidden = !hayOverflow;
  next.hidden = !hayOverflow;
  if (hayOverflow) {
    prev.disabled = el.scrollLeft <= 2;
    next.disabled = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
  }
}

function tabs() {
  const cs = categoriasVisibles();
  if (cat !== "todas" && !cs.some(c => c.id === cat)) cat = "todas";
  $("#tabs").innerHTML = [{ id: "todas", t: "Todo", tipo: "simple" }, ...cs]
    .map(c => '<button type="button" class="tab' + (c.id === cat ? " on" : "") + (c.tipo === "auto" ? " tab-auto" : "") + '" data-c="' + esc(c.id) + '">' + esc(c.t) + "</button>")
    .join("");
  requestAnimationFrame(actualizarFlechasTabs);
}

function renderPrecio(item, modoCat) {
  if (modoCat === "pizza") {
    return '<span class="pr">' + eur(item.m) + '</span><span class="pr">' + eur(item.f) + "</span>";
  }
  if (modoCat === "mixto") {
    if (item._tipo === "pizza") {
      return '<span class="pr pr-mix"><small>M</small>' + eur(item.m) + ' · <small>F</small>' + eur(item.f) + "</span>";
    }
    return '<span class="pr">' + eur(item.p) + "</span>";
  }
  return '<span class="pr">' + eur(item.p) + "</span>";
}

function pinta() {
  const q = norm($("#q").value.trim());
  const desplegable = !!(D.preferencias && D.preferencias.categoriasDesplegables);
  const etMap = mapaEtiquetas();
  const cs = categoriasVisibles().filter(c => cat === "todas" || c.id === cat);

  // Si está en modo desplegable y no hay ninguna abierta aún, abrir la primera visible
  if (desplegable && abiertas.size === 0 && cs.length > 0) {
    abiertas.add(cs[0].id);
  }

  let total = 0;
  $("#lista").innerHTML = cs.map(c => {
    const baseItems = itemsDeCategoria(c);
    const its = baseItems.filter(i => {
      if (!q) return true;
      const tagsTxt = (i.etiquetas || []).map(id => etMap.get(id)?.nombre || "").join(" ");
      return norm(i.n + " " + (i.d || "") + " " + tagsTxt).includes(q);
    });
    if (!its.length) return "";
    total += its.length;

    const tipos = new Set(its.map(i => i._tipo));
    const modoCat = c.tipo === "pizza" ? "pizza" : (c.tipo === "auto" ? (tipos.size === 1 && tipos.has("pizza") ? "pizza" : (tipos.size > 1 ? "mixto" : "simple")) : "simple");

    const estaAbierta = !desplegable || !!q || cat !== "todas" || abiertas.has(c.id);
    const colsHtml = modoCat === "pizza"
      ? '<div class="cols-grid"><div class="cols"><span>Mediana</span><span>Familiar</span></div>' + (its.length > 1 ? '<div class="cols cols-pc"><span>Mediana</span><span>Familiar</span></div>' : "") + "</div>"
      : "";

    const headHtml = desplegable
      ? '<button type="button" class="cat-toggle" data-toggle-cat="' + esc(c.id) + '" aria-expanded="' + (estaAbierta ? "true" : "false") + '"><span class="cat-toggle-in"><h3>' + esc(c.t) + '</h3><span class="cat-count">' + its.length + '</span><span class="cat-chev">▾</span></span></button>'
      : '<div class="cat-head"><h3>' + esc(c.t) + "</h3></div>";

    const itemsHtml = its.map(i => {
      const chips = [];
      if (i.agotadoHoy) chips.push('<span class="chapa-agotado">Agotado hoy</span>');
      for (const eid of (i.etiquetas || [])) {
        const et = etMap.get(eid);
        if (et) chips.push('<span class="tag" style="--tc:' + esc(et.color || "#d96528") + '">' + esc(et.nombre) + "</span>");
      }
      return '<article class="item' + (i.agotadoHoy ? " agotado" : "") + '">' +
        '<div class="fl"><h4>' + esc(i.n) + '</h4><span class="puntos"></span>' + renderPrecio(i, modoCat) + "</div>" +
        (chips.length ? '<div class="meta-tags">' + chips.join("") + "</div>" : "") +
        (i.d ? "<p>" + esc(i.d) + "</p>" : "") +
        "</article>";
    }).join("");

    return '<section class="cat' + (desplegable ? " desplegable" : "") + (!estaAbierta ? " plegada" : "") + '" data-cat="' + esc(c.id) + '">' +
      headHtml +
      '<div class="cat-body">' + colsHtml + '<div class="items">' + itemsHtml + "</div></div></section>";
  }).join("");

  $("#vacio").hidden = total > 0;
}

function modal(o) { $("#modal").hidden = !o; }

document.addEventListener("click", e => {
  const t = e.target.closest("[data-c]");
  if (t) {
    cat = t.dataset.c;
    if (cat !== "todas") abiertas.add(cat);
    tabs();
    pinta();
    const activeBtn = $("#tabs .tab.on");
    if (activeBtn) activeBtn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    return;
  }
  const tog = e.target.closest("[data-toggle-cat]");
  if (tog) {
    const cid = tog.dataset.toggleCat;
    if (abiertas.has(cid)) abiertas.delete(cid);
    else abiertas.add(cid);
    pinta();
    return;
  }
  if (e.target.closest("#tabsPrev")) {
    $("#tabs").scrollBy({ left: -260, behavior: "smooth" });
    return;
  }
  if (e.target.closest("#tabsNext")) {
    $("#tabs").scrollBy({ left: 260, behavior: "smooth" });
    return;
  }
  if (e.target.closest("[data-pedido]")) modal(true);
  if (e.target.closest(".cerrar") || e.target.id === "modal") modal(false);
});

document.addEventListener("keydown", e => { if (e.key === "Escape") modal(false); });

$("#q").addEventListener("input", () => {
  if ($("#q").value && cat !== "todas") { cat = "todas"; tabs(); }
  pinta();
});

// Scroll horizontal con rueda del ratón sobre la barra de categorías
$("#tabs").addEventListener("wheel", e => {
  const el = $("#tabs");
  if (el.scrollWidth > el.clientWidth + 2 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
    e.preventDefault();
    el.scrollLeft += e.deltaY;
  }
}, { passive: false });

$("#tabs").addEventListener("scroll", actualizarFlechasTabs, { passive: true });
window.addEventListener("resize", actualizarFlechasTabs);

cargar().then(d => {
  D = d;
  pintarLocal(d.local);
  document.title = (d.local.nombre || "Pizzería La Tentación") + " · Puerto Lumbreras";
  tabs();
  pinta();
  setInterval(() => estado(D.local), 60000);
});
