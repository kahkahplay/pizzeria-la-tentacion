const API = "https://pizzeria-la-tentacion-api.kk-digital-studio.workers.dev";
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const eur = n => Number(n || 0).toFixed(2).replace(".", ",") + " €";
const esPrecioVacio = v => v === null || v === undefined || v === "" || Number.isNaN(Number(v));
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const ETIQUETAS_DEF = [
  { id: "recomendada", nombre: "Recomendada", color: "#e8772e" },
  { id: "oferta", nombre: "Oferta", color: "#c82333" },
  { id: "mas-vendidas", nombre: "Más vendidas", color: "#eab308" },
  { id: "novedad", nombre: "Novedad", color: "#2b8a57" },
  { id: "picante", nombre: "Picante", color: "#d9381e" },
  { id: "vegetariana", nombre: "Vegetariana", color: "#3d9970" }
];

const DIAS_NOMBRES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const DIAS_ORDEN = [1, 2, 3, 4, 5, 6, 0];

const REDES_META = [
  {
    key: "instagram",
    label: "Instagram",
    svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.8 2h8.4A5.8 5.8 0 0 1 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8A5.8 5.8 0 0 1 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10m0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg>'
  },
  {
    key: "facebook",
    label: "Facebook",
    svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z"/></svg>'
  },
  {
    key: "tiktok",
    label: "TikTok",
    svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z"/></svg>'
  },
  {
    key: "web",
    label: "Web",
    svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20m6.93 6h-2.95a15.65 15.65 0 0 0-1.38-3.56A8.03 8.03 0 0 1 18.93 8M12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96M4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26m.81 2h2.95c.32 1.25.78 2.45 1.38 3.56A7.987 7.987 0 0 1 5.07 16m2.95-8H5.07a7.987 7.987 0 0 1 4.33-3.56A15.65 15.65 0 0 0 8.02 8M12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96M14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2m.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8.03 8.03 0 0 1-4.33 3.56M16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z"/></svg>'
  }
];

let D = null;
let cat = "todas";
let abiertas = new Set();
let abiertasInicializadas = false;

// Estado del slider de banners
let sliderIdx = 0;
let sliderTimer = null;
let sliderPausado = false;
let sliderBanners = [];

function esColorClaro(hex) {
  const m = String(hex || "").trim().match(/^#([0-9a-f]{6})$/i);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const lin = c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum > 0.34;
}

function construirHorariosDesdeLegacy(L) {
  const cerr = Array.isArray(L.diasCerrado) ? L.diasCerrado : [1];
  const ap = String(L.apertura ?? 19).padStart(2, "0") + ":00";
  const ciVal = Number(L.cierre ?? 24);
  const ci = (ciVal === 24 || ciVal === 0) ? "00:00" : String(ciVal).padStart(2, "0") + ":00";
  const out = {};
  for (const d of DIAS_ORDEN) {
    out[String(d)] = cerr.includes(d)
      ? { cerrado: true, tramos: [] }
      : { cerrado: false, tramos: [{ desde: ap, hasta: ci }] };
  }
  return out;
}

function aMinutos(hhmm, esCierre) {
  const m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  let h = Number(m[1]), min = Number(m[2]);
  if (h === 24 && min === 0) return 1440;
  if (esCierre && h === 0 && min === 0) return 1440;
  return h * 60 + min;
}

function formatearTramos(tramos) {
  return (tramos || [])
    .filter(t => t && t.desde && t.hasta)
    .map(t => "de " + t.desde + " a " + t.hasta)
    .join(" y ");
}

function resumenHorarios(hs) {
  if (!hs || typeof hs !== "object") return "";
  const grupos = [];
  for (const d of DIAS_ORDEN) {
    const cfg = hs[String(d)] || { cerrado: true, tramos: [] };
    const clave = cfg.cerrado || !cfg.tramos || !cfg.tramos.length
      ? "cerrado"
      : formatearTramos(cfg.tramos);
    const ult = grupos[grupos.length - 1];
    if (ult && ult.clave === clave) {
      ult.dias.push(d);
    } else {
      grupos.push({ dias: [d], clave });
    }
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  return grupos.map(g => {
    const dTxt = g.dias.length === 1
      ? DIAS_NOMBRES[g.dias[0]]
      : g.dias.length === 2
        ? DIAS_NOMBRES[g.dias[0]] + " y " + DIAS_NOMBRES[g.dias[1]]
        : DIAS_NOMBRES[g.dias[0]] + " a " + DIAS_NOMBRES[g.dias[g.dias.length - 1]];
    return cap(dTxt) + " " + g.clave;
  }).join(" · ");
}

function evaluarEstadoHorario(L, nowOverride) {
  if (L.cerradoHoy) {
    const txt = (L.mensajeCerrado || "").trim();
    return { abierto: false, texto: txt ? "● Cerrado · " + txt : "● Cerrado hoy" };
  }
  const now = nowOverride || new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Madrid" }));
  const diaHoy = now.getDay();
  const minAhora = now.getHours() * 60 + now.getMinutes();
  const hs = (L.horariosSemana && typeof L.horariosSemana === "object")
    ? L.horariosSemana
    : construirHorariosDesdeLegacy(L);

  // 1. Comprobar si venimos de un tramo de ayer que cruza la medianoche (ej. 20:00 -> 01:30)
  const diaAyer = (diaHoy + 6) % 7;
  const cfgAyer = hs[String(diaAyer)];
  if (cfgAyer && !cfgAyer.cerrado && Array.isArray(cfgAyer.tramos)) {
    for (const tr of cfgAyer.tramos) {
      const ini = aMinutos(tr.desde, false);
      const finRaw = aMinutos(tr.hasta, false);
      if (ini != null && finRaw != null && finRaw > 0 && finRaw < ini && minAhora < finRaw) {
        return { abierto: true, texto: "● Abierto ahora · hasta las " + tr.hasta };
      }
    }
  }

  // 2. Comprobar tramos de hoy
  const cfgHoy = hs[String(diaHoy)] || { cerrado: true, tramos: [] };
  const tramosHoy = (!cfgHoy.cerrado && Array.isArray(cfgHoy.tramos))
    ? cfgHoy.tramos
        .map(t => {
          const ini = aMinutos(t.desde, false);
          let fin = aMinutos(t.hasta, true);
          if (ini == null || fin == null) return null;
          if (fin <= ini) fin += 1440; // cruza medianoche
          return { ini, fin, desde: t.desde, hasta: t.hasta };
        })
        .filter(Boolean)
        .sort((a, b) => a.ini - b.ini)
    : [];

  for (const tr of tramosHoy) {
    if (minAhora >= tr.ini && minAhora < tr.fin) {
      return { abierto: true, texto: "● Abierto ahora · hasta las " + tr.hasta };
    }
  }

  // 3. Próximo tramo más tarde hoy
  const proxHoy = tramosHoy.find(tr => tr.ini > minAhora);
  if (proxHoy) {
    return { abierto: false, texto: "Cerrado ahora · Abre hoy a las " + proxHoy.desde };
  }

  // 4. Próximo día abierto (hasta 7 días adelante)
  for (let off = 1; off <= 7; off++) {
    const dSig = (diaHoy + off) % 7;
    const cfgSig = hs[String(dSig)];
    if (cfgSig && !cfgSig.cerrado && Array.isArray(cfgSig.tramos) && cfgSig.tramos.length) {
      const primero = cfgSig.tramos
        .filter(t => t && t.desde)
        .sort((a, b) => (aMinutos(a.desde, false) ?? 9999) - (aMinutos(b.desde, false) ?? 9999))[0];
      if (primero) {
        const pref = cfgHoy.cerrado ? ("Cerrado hoy " + DIAS_NOMBRES[diaHoy]) : "Cerrado ahora";
        const cuando = off === 1 ? "mañana" : ("el " + DIAS_NOMBRES[dSig]);
        return { abierto: false, texto: pref + " · Abre " + cuando + " a las " + primero.desde };
      }
    }
  }
  return { abierto: false, texto: "Cerrado ahora" };
}

function normalizar(d) {
  d = d || {};
  d.local = Object.assign({ cerradoHoy: false, mensajeCerrado: "" }, d.local || {});
  d.local.redes = Object.assign({ instagram: "", facebook: "", tiktok: "", web: "" }, d.local.redes || {});
  if (!d.local.horariosSemana || typeof d.local.horariosSemana !== "object") {
    d.local.horariosSemana = construirHorariosDesdeLegacy(d.local);
  }
  d.preferencias = Object.assign({ categoriasDesplegables: false }, d.preferencias || {});
  if (!Array.isArray(d.etiquetas)) d.etiquetas = ETIQUETAS_DEF.map(x => ({ ...x }));
  d.banners = (Array.isArray(d.banners) ? d.banners : []).map((b, idx) => ({
    id: b.id || ("banner-" + idx),
    img: String(b.img || ""),
    alt: String(b.alt || ""),
    categoriaId: String(b.categoriaId || ""),
    activo: b.activo !== false
  }));
  d.categorias = (Array.isArray(d.categorias) ? d.categorias : []).map(c => ({
    ...c,
    oculto: !!c.oculto,
    items: (Array.isArray(c.items) ? c.items : []).map(i => ({
      ...i,
      oculto: !!i.oculto,
      agotadoHoy: !!i.agotadoHoy,
      etiquetas: Array.isArray(i.etiquetas) ? i.etiquetas : [],
      foto: String(i.foto || "")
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
  if (!e) return;
  const r = evaluarEstadoHorario(L);
  e.textContent = r.texto;
  e.className = "estado " + (r.abierto ? "abierto" : "cerrado");
}

function urlSegura(u) {
  const s = String(u || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  return "";
}

function pintarRedes(redes) {
  const enlaces = REDES_META
    .map(m => ({ ...m, url: urlSegura(redes && redes[m.key]) }))
    .filter(m => m.url);
  const html = enlaces.map(m =>
    '<a class="red-link" href="' + esc(m.url) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(m.label) + '">' +
      m.svg + "<span>" + esc(m.label) + "</span></a>"
  ).join("");
  for (const sel of ["#redesInfo", "#redesFooter"]) {
    const el = $(sel);
    if (!el) continue;
    el.innerHTML = html;
    el.hidden = !html;
  }
}

function pintarLocal(L) {
  const telL = "tel:+34" + String(L.telefono || "").replace(/\D/g, "").replace(/^34(?=\d{9}$)/, "");
  const wa = "https://wa.me/" + String(L.whatsapp || "").replace(/\D/g, "") + "?text=" + encodeURIComponent("Hola " + L.nombre + ", quiero hacer un pedido");
  $$("[data-llamar]").forEach(a => a.href = telL);
  $$("[data-wa]").forEach(a => a.href = wa);
  $$("[data-k]").forEach(el => el.textContent = L[el.dataset.k] ?? "");
  $("#tel").textContent = L.telefono || "";
  const horTxt = (L.horario && String(L.horario).trim()) || resumenHorarios(L.horariosSemana);
  $("#horario").textContent = horTxt;
  $("#direccion").textContent = L.direccion || "";
  $("#mapa").href = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent((L.nombre || "") + " " + (L.direccion || ""));
  $("#extra").textContent = "Por cada ingrediente extra: " + eur(L.extraMediana) + " en medianas y " + eur(L.extraFamiliar) + " en familiares";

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

  const av = $("#aviso");
  if (L.aviso && String(L.aviso).trim()) {
    av.textContent = L.aviso;
    av.hidden = false;
  } else {
    av.hidden = true;
  }

  pintarRedes(L.redes);
  estado(L);
}

// --- BANNER SLIDER ---
function pararSlider() {
  if (sliderTimer) { clearInterval(sliderTimer); sliderTimer = null; }
}

function irASlide(idx) {
  if (!sliderBanners.length) return;
  sliderIdx = ((idx % sliderBanners.length) + sliderBanners.length) % sliderBanners.length;
  const track = $("#bannerTrack");
  if (track) track.style.transform = "translateX(-" + (sliderIdx * 100) + "%)";
  $$(".banner-dot").forEach((d, i) => {
    d.classList.toggle("on", i === sliderIdx);
    d.setAttribute("aria-current", i === sliderIdx ? "true" : "false");
  });
}

function arrancarSlider() {
  pararSlider();
  if (sliderBanners.length <= 1) return;
  sliderTimer = setInterval(() => {
    if (!sliderPausado) irASlide(sliderIdx + 1);
  }, 4500);
}

function navegarACategoria(cid) {
  if (!cid) return;
  const existe = categoriasVisibles().some(c => c.id === cid);
  if (!existe) return;
  if ($("#q").value) $("#q").value = "";
  if (cat !== "todas" && cat !== cid) cat = "todas";
  abiertas.add(cid);
  abiertasInicializadas = true;
  tabs();
  pinta();
  requestAnimationFrame(() => {
    const sec = document.querySelector('section.cat[data-cat="' + CSS.escape(cid) + '"]');
    if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

function pintarBanners() {
  const wrap = $("#bannerSlider");
  if (!wrap) return;
  pararSlider();
  sliderBanners = (D.banners || []).filter(b => b && b.activo && b.img && String(b.img).trim());
  sliderIdx = 0;

  if (!sliderBanners.length) {
    wrap.hidden = true;
    wrap.innerHTML = "";
    return;
  }

  const slidesHtml = sliderBanners.map((b, i) => {
    const hasCat = !!b.categoriaId;
    return '<button type="button" class="banner-slide' + (hasCat ? " clickable" : "") + '" data-banner-cat="' + esc(b.categoriaId || "") + '" aria-label="' + esc(b.alt || ("Promoción " + (i + 1))) + '">' +
      '<img src="' + esc(b.img) + '" alt="' + esc(b.alt || ("Promoción " + (i + 1))) + '" loading="' + (i === 0 ? "eager" : "lazy") + '">' +
    "</button>";
  }).join("");

  const dotsHtml = sliderBanners.length > 1
    ? '<div class="banner-dots" role="tablist" aria-label="Elegir banner">' +
        sliderBanners.map((_, i) =>
          '<button type="button" class="banner-dot' + (i === 0 ? " on" : "") + '" data-banner-dot="' + i + '" aria-label="Ir al banner ' + (i + 1) + '" aria-current="' + (i === 0 ? "true" : "false") + '"></button>'
        ).join("") +
      "</div>"
    : "";

  wrap.innerHTML = '<div class="banner-box" id="bannerBox"><div class="banner-track" id="bannerTrack">' + slidesHtml + "</div>" + dotsHtml + "</div>";
  wrap.hidden = false;

  const box = $("#bannerBox");
  let touchStartX = 0, touchStartY = 0, dragged = false;

  box.addEventListener("mouseenter", () => { sliderPausado = true; });
  box.addEventListener("mouseleave", () => { sliderPausado = false; });

  box.addEventListener("touchstart", e => {
    sliderPausado = true;
    dragged = false;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }, { passive: true });

  box.addEventListener("touchmove", e => {
    const dx = e.touches[0].clientX - touchStartX;
    const dy = e.touches[0].clientY - touchStartY;
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) dragged = true;
  }, { passive: true });

  box.addEventListener("touchend", e => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (sliderBanners.length > 1 && Math.abs(dx) > 40) {
      irASlide(dx < 0 ? sliderIdx + 1 : sliderIdx - 1);
      dragged = true;
    }
    setTimeout(() => { sliderPausado = false; }, 1200);
  }, { passive: true });

  box.addEventListener("click", e => {
    const dot = e.target.closest("[data-banner-dot]");
    if (dot) {
      irASlide(Number(dot.dataset.bannerDot));
      arrancarSlider();
      return;
    }
    if (dragged) { dragged = false; return; }
    const slide = e.target.closest("[data-banner-cat]");
    if (slide && slide.dataset.bannerCat) {
      navegarACategoria(slide.dataset.bannerCat);
    }
  });

  arrancarSlider();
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

function fmtPrecioSimple(val) {
  if (esPrecioVacio(val)) return '<span class="pr pr-consultar">Consultar</span>';
  return '<span class="pr">' + eur(val) + "</span>";
}

function renderPrecio(item, modoCat) {
  if (modoCat === "pizza") {
    const pm = esPrecioVacio(item.m) ? '<span class="pr pr-consultar">Consultar</span>' : '<span class="pr">' + eur(item.m) + "</span>";
    const pf = esPrecioVacio(item.f) ? '<span class="pr pr-consultar">Consultar</span>' : '<span class="pr">' + eur(item.f) + "</span>";
    return pm + pf;
  }
  if (modoCat === "mixto") {
    if (item._tipo === "pizza") {
      const pm = esPrecioVacio(item.m) ? "Consultar" : eur(item.m);
      const pf = esPrecioVacio(item.f) ? "Consultar" : eur(item.f);
      return '<span class="pr pr-mix"><span class="pr-par"><small>M</small>' + pm + '</span><span class="pr-sep">·</span><span class="pr-par"><small>F</small>' + pf + "</span></span>";
    }
    return fmtPrecioSimple(item.p);
  }
  return fmtPrecioSimple(item.p);
}

function pinta() {
  const q = norm($("#q").value.trim());
  const desplegable = !!(D.preferencias && D.preferencias.categoriasDesplegables);
  const etMap = mapaEtiquetas();
  const cs = categoriasVisibles().filter(c => cat === "todas" || c.id === cat);

  // Abrir la primera categoría solo la primera vez (luego se puede plegar libremente)
  if (desplegable && !abiertasInicializadas && cs.length > 0) {
    abiertas.add(cs[0].id);
    abiertasInicializadas = true;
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
      ? '<button type="button" class="cat-toggle" data-toggle-cat="' + esc(c.id) + '" aria-expanded="' + (estaAbierta ? "true" : "false") + '">' +
          '<span class="cat-toggle-in"><h3>' + esc(c.t) + '</h3><span class="cat-count">' + its.length + '</span><span class="cat-chev" aria-hidden="true">▾</span></span>' +
        "</button>"
      : '<div class="cat-head"><h3>' + esc(c.t) + "</h3></div>";

    const itemsHtml = its.map(i => {
      const chips = [];
      if (i.agotadoHoy) chips.push('<span class="chapa-agotado">Agotado hoy</span>');
      for (const eid of (i.etiquetas || [])) {
        const et = etMap.get(eid);
        if (et) {
          const col = et.color || "#d96528";
          const clara = esColorClaro(col) ? " tag-clara" : "";
          chips.push('<span class="tag' + clara + '" style="--tc:' + esc(col) + '">' + esc(et.nombre) + "</span>");
        }
      }
      const tieneFoto = !!(i.foto && String(i.foto).trim());
      const flCls = modoCat === "mixto" && i._tipo === "pizza" ? "fl fl-mix" : "fl";
      const cuerpo =
        '<div class="' + flCls + '"><h4>' + esc(i.n) + '</h4><span class="puntos"></span>' + renderPrecio(i, modoCat) + "</div>" +
        (chips.length ? '<div class="meta-tags">' + chips.join("") + "</div>" : "") +
        (i.d ? "<p>" + esc(i.d) + "</p>" : "");

      if (tieneFoto) {
        return '<article class="item con-foto' + (i.agotadoHoy ? " agotado" : "") + '">' +
          '<button type="button" class="item-foto-btn" data-ver-foto="' + esc(i.foto) + '" data-ver-titulo="' + esc(i.n) + '" data-ver-desc="' + esc(i.d || "") + '" aria-label="Ver foto de ' + esc(i.n) + '">' +
            '<img src="' + esc(i.foto) + '" alt="' + esc(i.n) + '" loading="lazy">' +
          "</button>" +
          '<div class="item-info">' + cuerpo + "</div>" +
        "</article>";
      }

      return '<article class="item' + (i.agotadoHoy ? " agotado" : "") + '">' + cuerpo + "</article>";
    }).join("");

    return '<section class="cat' + (desplegable ? " desplegable" : "") + (!estaAbierta ? " plegada" : "") + '" data-cat="' + esc(c.id) + '">' +
      headHtml +
      '<div class="cat-body">' + colsHtml + '<div class="items">' + itemsHtml + "</div></div></section>";
  }).join("");

  $("#vacio").hidden = total > 0;
}

function modal(o) { $("#modal").hidden = !o; }
function modalFoto(src, titulo, desc) {
  const m = $("#modalFoto");
  if (!m) return;
  if (!src) { m.hidden = true; return; }
  $("#mfImg").src = src;
  $("#mfImg").alt = titulo || "";
  $("#mfTitulo").textContent = titulo || "";
  $("#mfDesc").textContent = desc || "";
  m.hidden = false;
}

document.addEventListener("click", e => {
  const t = e.target.closest("[data-c]");
  if (t) {
    cat = t.dataset.c;
    if (cat !== "todas") { abiertas.add(cat); abiertasInicializadas = true; }
    tabs();
    pinta();
    const activeBtn = $("#tabs .tab.on");
    if (activeBtn) activeBtn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    return;
  }
  const tog = e.target.closest("[data-toggle-cat]");
  if (tog) {
    const cid = tog.dataset.toggleCat;
    abiertasInicializadas = true;
    if (abiertas.has(cid)) abiertas.delete(cid);
    else abiertas.add(cid);
    pinta();
    return;
  }
  const fotoBtn = e.target.closest("[data-ver-foto]");
  if (fotoBtn) {
    modalFoto(fotoBtn.dataset.verFoto, fotoBtn.dataset.verTitulo, fotoBtn.dataset.verDesc);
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
  if (e.target.closest("#modal .cerrar") || e.target.id === "modal") modal(false);
  if (e.target.closest("#modalFoto .cerrar") || e.target.id === "modalFoto") modalFoto("");
});

document.addEventListener("keydown", e => {
  if (e.key === "Escape") { modal(false); modalFoto(""); }
});

$("#q").addEventListener("input", () => {
  if ($("#q").value && cat !== "todas") { cat = "todas"; tabs(); }
  pinta();
});

$("#tabs").addEventListener("wheel", e => {
  const el = $("#tabs");
  if (el.scrollWidth > el.clientWidth + 2 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
    e.preventDefault();
    el.scrollLeft += e.deltaY;
  }
}, { passive: false });

$("#tabs").addEventListener("scroll", actualizarFlechasTabs, { passive: true });
window.addEventListener("resize", actualizarFlechasTabs);

// Exponer utilidades puras para pruebas unitarias si se importa en Node o navegador
window.__TENTACION_UTILS__ = { evaluarEstadoHorario, resumenHorarios, esColorClaro, esPrecioVacio };

cargar().then(d => {
  D = d;
  pintarLocal(d.local);
  pintarBanners();
  document.title = (d.local.nombre || "Pizzería La Tentación") + " · Puerto Lumbreras";
  tabs();
  pinta();
  setInterval(() => estado(D.local), 60000);
});
