const API = "https://pizzeria-la-tentacion-api.kk-digital-studio.workers.dev";
const PUBLIC_URL = "https://kahkahplay.github.io/pizzeria-la-tentacion/";
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const tok = () => localStorage.getItem("tk") || sessionStorage.getItem("tk");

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

const REDES_CAMPOS = [
  ["instagram", "Instagram (URL completa)", "https://www.instagram.com/pizzerialatentacion_/"],
  ["facebook", "Facebook (URL completa)", "https://www.facebook.com/..."],
  ["tiktok", "TikTok (URL completa)", "https://www.tiktok.com/@..."],
  ["web", "Otra web / enlace", "https://..."]
];

const LF = [
  ["nombre", "Nombre del local"],
  ["telefono", "Teléfono"],
  ["whatsapp", "WhatsApp (con prefijo, ej. 34621188539)"],
  ["direccion", "Dirección"],
  ["valoracion", "Valoración Google"],
  ["resenas", "Nº reseñas", "number"],
  ["extraMediana", "Extra por ingrediente · mediana (€)", "number"],
  ["extraFamiliar", "Extra por ingrediente · familiar (€)", "number"],
  ["aviso", "Aviso superior (banner, vacío = oculto)"]
];

let D = null;
let guardados = [];
let tabActiva = "carta";
let abiertasPanel = new Set();
let filtroPanel = "";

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

function sincronizarHorarioResumen() {
  const txt = resumenHorarios(D.local.horariosSemana);
  D.local.horario = txt;
  const cerrados = [];
  for (const d of DIAS_ORDEN) {
    const cfg = D.local.horariosSemana[String(d)];
    if (!cfg || cfg.cerrado || !cfg.tramos || !cfg.tramos.length) cerrados.push(d);
  }
  D.local.diasCerrado = cerrados;
  const el = $("#horResumen");
  if (el) el.textContent = txt;
}

function resolverImgPreview(url) {
  const s = String(url || "").trim();
  if (!s) return "";
  if (/^(https?:|data:|\/)/i.test(s)) return s;
  return "../" + s;
}

function normalizar(d) {
  d = d || {};
  d.version = 3;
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

function msg(t, ok = true) {
  $("#msg").textContent = t;
  $("#msg").style.color = ok ? "#86f0aa" : "#ff8d8d";
}

function marcarPendiente() {
  msg("Cambios sin guardar", false);
}

function cambiarTab(nombre) {
  tabActiva = nombre;
  $$(".ntab").forEach(b => b.classList.toggle("on", b.dataset.tab === nombre));
  $$(".tab-panel").forEach(p => { p.hidden = p.id !== "tab-" + nombre; });
  if (nombre === "local") renderQrPreview();
  if (nombre === "guardados") cargarGuardados();
}

function contarPlatosEtiqueta(eid) {
  if (!eid || !D) return 0;
  let n = 0;
  for (const c of D.categorias) {
    if (c.tipo === "auto" || c.oculto) continue;
    for (const i of c.items) {
      if (!i.oculto && (i.etiquetas || []).includes(eid)) n++;
    }
  }
  return n;
}

// --- COMPRESIÓN Y SUBIDA DE IMÁGENES ---
function comprimirImagen(file, maxAncho, calidad) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("El archivo no es una imagen válida."));
      img.onload = () => {
        const escala = img.width > maxAncho ? (maxAncho / img.width) : 1;
        const w = Math.max(1, Math.round(img.width * escala));
        const h = Math.max(1, Math.round(img.height * escala));
        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        const ctx = cv.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        resolve(cv.toDataURL("image/jpeg", calidad));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function subirImagenOptimizada(file, maxAncho, calidad) {
  msg("Optimizando y subiendo imagen…", true);
  const dataUrl = await comprimirImagen(file, maxAncho, calidad);
  try {
    const r = await fetch(API + "/api/media", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok() },
      body: JSON.stringify({ dataUrl })
    });
    const j = await r.json();
    if (r.status === 401) { salir(); $("#err").textContent = j.error; return null; }
    if (r.ok && j.url) {
      msg("Imagen subida (pulsa Guardar cambios)", false);
      return j.url;
    }
  } catch (e) {}
  msg("Imagen preparada en local (pulsa Guardar cambios)", false);
  return dataUrl;
}

// --- RENDERS ---
function renderHorarios() {
  const hs = D.local.horariosSemana;
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  $("#horariosEditor").innerHTML = DIAS_ORDEN.map(d => {
    const key = String(d);
    const cfg = hs[key] || { cerrado: true, tramos: [] };
    const modo = cfg.cerrado ? "cerrado" : (cfg.tramos.length >= 2 ? "partido" : "unico");
    const t1 = cfg.tramos[0] || { desde: "19:00", hasta: "00:00" };
    const t2 = cfg.tramos[1] || { desde: "19:30", hasta: "00:00" };

    let tramosHtml = "";
    if (modo === "unico") {
      tramosHtml = '<div class="hor-tramos">' +
        '<span class="hor-tramo">De <input type="time" data-hor-dia="' + key + '" data-hor-tr="0" data-hor-f="desde" value="' + esc(t1.desde) + '"> a <input type="time" data-hor-dia="' + key + '" data-hor-tr="0" data-hor-f="hasta" value="' + esc(t1.hasta) + '"></span>' +
      "</div>";
    } else if (modo === "partido") {
      tramosHtml = '<div class="hor-tramos">' +
        '<span class="hor-tramo">Mediodía: <input type="time" data-hor-dia="' + key + '" data-hor-tr="0" data-hor-f="desde" value="' + esc(t1.desde) + '"> a <input type="time" data-hor-dia="' + key + '" data-hor-tr="0" data-hor-f="hasta" value="' + esc(t1.hasta) + '"></span>' +
        '<span class="hor-tramo">Noche: <input type="time" data-hor-dia="' + key + '" data-hor-tr="1" data-hor-f="desde" value="' + esc(t2.desde) + '"> a <input type="time" data-hor-dia="' + key + '" data-hor-tr="1" data-hor-f="hasta" value="' + esc(t2.hasta) + '"></span>' +
      "</div>";
    }

    return '<div class="hor-row">' +
      '<div class="hor-top">' +
        '<span class="hor-dia">' + cap(DIAS_NOMBRES[d]) + '</span>' +
        '<select aria-label="Tipo de horario para ' + DIAS_NOMBRES[d] + '" data-hor-modo="' + key + '">' +
          '<option value="cerrado"' + (modo === "cerrado" ? " selected" : "") + '>Cerrado</option>' +
          '<option value="unico"' + (modo === "unico" ? " selected" : "") + '>Turno único</option>' +
          '<option value="partido"' + (modo === "partido" ? " selected" : "") + '>Turno partido (mediodía/noche)</option>' +
        "</select>" +
      "</div>" +
      tramosHtml +
    "</div>";
  }).join("");
  sincronizarHorarioResumen();
}

function renderRedes() {
  const redes = D.local.redes || {};
  $("#redesEditor").innerHTML = REDES_CAMPOS.map(([k, lbl, ph]) =>
    '<label>' + lbl + '<input type="url" data-red="' + k + '" placeholder="' + esc(ph) + '" value="' + esc(redes[k] || "") + '"></label>'
  ).join("");
}

function renderLocal() {
  $("#chkCerradoHoy").checked = !!D.local.cerradoHoy;
  $("#txtMensajeCerrado").value = D.local.mensajeCerrado || "";
  renderHorarios();
  renderRedes();
  $("#local").innerHTML = LF.map(([k, l, t]) =>
    '<label>' + l + '<input data-l="' + k + '" type="' + (t || "text") + '" step="0.01" value="' + esc(D.local[k]) + '"></label>'
  ).join("");
  $("#qrUrl").textContent = PUBLIC_URL;
}

function renderBanners() {
  const total = D.banners.length;
  const catOpts = '<option value="">Ninguna (solo informativo)</option>' +
    D.categorias.map(c => '<option value="' + esc(c.id) + '">' + esc(c.t) + "</option>").join("");

  if (!total) {
    $("#listaBanners").innerHTML = '<p class="ayuda" style="margin:4px 0">No hay banners añadidos. La sección superior permanecerá oculta en la carta.</p>';
    return;
  }

  $("#listaBanners").innerHTML = D.banners.map((b, bi) => {
    const prevSrc = resolverImgPreview(b.img);
    const catSelect = '<select aria-label="Categoría destino" data-b-idx="' + bi + '" data-b-f="categoriaId">' +
      catOpts.replace('value="' + esc(b.categoriaId) + '"', 'value="' + esc(b.categoriaId) + '" selected') +
    "</select>";

    return '<div class="banner-card' + (!b.activo ? " inactivo" : "") + '">' +
      '<div class="banner-prev-wrap">' +
        (prevSrc ? '<img src="' + esc(prevSrc) + '" alt="' + esc(b.alt || "Vista previa") + '">' : '<span>Sin imagen todavía</span>') +
      "</div>" +
      '<div class="banner-fields">' +
        '<label>Ruta o URL de la imagen<input type="text" data-b-idx="' + bi + '" data-b-f="img" placeholder="img/banners/... o https://..." value="' + esc(b.img) + '"></label>' +
        '<label>Categoría destino al tocar' + catSelect + "</label>" +
        '<label>Texto alternativo (accesibilidad)<input type="text" data-b-idx="' + bi + '" data-b-f="alt" placeholder="Ej. Nuevas hamburguesas smash" value="' + esc(b.alt) + '"></label>' +
      "</div>" +
      '<div class="banner-acc">' +
        '<label class="btn-file sec mini">📷 Subir imagen<input type="file" accept="image/*" data-b-upload="' + bi + '"></label>' +
        '<button type="button" class="mini" data-a="togBanner" data-b="' + bi + '">' + (b.activo ? "✓ Activo (desactivar)" : "Inactivo (activar)") + "</button>" +
        '<button type="button" class="mini" data-a="upBanner" data-b="' + bi + '"' + (bi === 0 ? " disabled" : "") + ' title="Subir">↑</button>' +
        '<button type="button" class="mini" data-a="dnBanner" data-b="' + bi + '"' + (bi === total - 1 ? " disabled" : "") + ' title="Bajar">↓</button>' +
        '<button type="button" class="mini peligro" data-a="delBanner" data-b="' + bi + '">Borrar</button>' +
      "</div>" +
    "</div>";
  }).join("");
}

function renderCarta() {
  const q = norm(filtroPanel.trim());
  const totalCats = D.categorias.length;

  $("#cats").innerHTML = D.categorias.map((c, ci) => {
    const esAuto = c.tipo === "auto";
    const itemsFiltrados = esAuto ? [] : c.items
      .map((item, ii) => ({ item, ii }))
      .filter(({ item }) => !q || norm(c.t + " " + item.n + " " + (item.d || "")).includes(q));

    if (q && !esAuto && itemsFiltrados.length === 0 && !norm(c.t).includes(q)) return "";
    if (q && esAuto && !norm(c.t).includes(q)) return "";

    const abierta = !!q || abiertasPanel.has(c.id);
    const cuenta = esAuto ? contarPlatosEtiqueta(c.etiquetaId) : c.items.length;

    const head = '<div class="cat-top">' +
      '<button type="button" class="mini cat-fold" data-a="foldCat" data-id="' + esc(c.id) + '" aria-label="Plegar o desplegar">' + (abierta ? "▾" : "▸") + "</button>" +
      '<button type="button" class="mini" data-a="upCat" data-c="' + ci + '"' + (ci === 0 ? " disabled" : "") + ' title="Subir categoría">↑</button>' +
      '<button type="button" class="mini" data-a="dnCat" data-c="' + ci + '"' + (ci === totalCats - 1 ? " disabled" : "") + ' title="Bajar categoría">↓</button>' +
      '<input class="cat-name" aria-label="Nombre categoría" data-c="' + ci + '" data-f="t" value="' + esc(c.t) + '">' +
      (esAuto
        ? '<span class="cat-auto-badge">Automática</span>' +
          '<select aria-label="Etiqueta vinculada" data-c="' + ci + '" data-f="etiquetaId">' +
          D.etiquetas.map(et => '<option value="' + esc(et.id) + '"' + (c.etiquetaId === et.id ? " selected" : "") + ">" + esc(et.nombre) + "</option>").join("") +
          "</select>"
        : '<select aria-label="Tipo de precio" data-c="' + ci + '" data-f="tipo">' +
          '<option value="pizza"' + (c.tipo === "pizza" ? " selected" : "") + '>Mediana/Familiar</option>' +
          '<option value="simple"' + (c.tipo !== "pizza" ? " selected" : "") + '>Precio único</option>' +
          "</select>"
      ) +
      '<span class="cat-meta">' + cuenta + (cuenta === 1 ? " plato" : " platos") + "</span>" +
      '<button type="button" class="mini" data-a="ocCat" data-c="' + ci + '">' + (c.oculto ? "Mostrar" : "Ocultar") + "</button>" +
      '<button type="button" class="mini peligro" data-a="delCat" data-c="' + ci + '">Borrar</button>' +
      "</div>";

    let body = "";
    if (esAuto) {
      const etObj = D.etiquetas.find(e => e.id === c.etiquetaId);
      body = '<div class="cat-body"><p class="ayuda" style="margin:4px 0 0">Categoría automática: muestra todos los platos visibles con la etiqueta <b>' + esc(etObj ? etObj.nombre : "sin etiqueta") + "</b> (" + cuenta + " ahora mismo).</p></div>";
    } else {
      const itemsHtml = itemsFiltrados.map(({ item: i, ii }) => {
        const preciosHtml = c.tipo === "pizza"
          ? '<input aria-label="Precio mediana" placeholder="Consultar" class="pm" type="number" step="0.01" data-c="' + ci + '" data-i="' + ii + '" data-f="m" value="' + (i.m ?? "") + '">' +
            '<input aria-label="Precio familiar" placeholder="Consultar" type="number" step="0.01" data-c="' + ci + '" data-i="' + ii + '" data-f="f" value="' + (i.f ?? "") + '">'
          : '<input aria-label="Precio" placeholder="Consultar" class="pm" type="number" step="0.01" data-c="' + ci + '" data-i="' + ii + '" data-f="p" value="' + (i.p ?? "") + '"><span></span>';

        const tagsHtml = D.etiquetas.map(et => {
          const on = (i.etiquetas || []).includes(et.id);
          const clara = esColorClaro(et.color) ? " tag-clara" : "";
          return '<label class="tag-chk' + (on ? " on" : "") + clara + '" style="--tc:' + esc(et.color) + '">' +
            '<input type="checkbox" data-tag-c="' + ci + '" data-tag-i="' + ii + '" data-tag-id="' + esc(et.id) + '"' + (on ? " checked" : "") + ">" +
            esc(et.nombre) + "</label>";
        }).join("");

        const fotoPrev = resolverImgPreview(i.foto);
        const fotoHtml = '<div class="it-foto">' +
          (fotoPrev ? '<img class="it-foto-thumb" src="' + esc(fotoPrev) + '" alt="Foto">' : "") +
          '<label class="btn-file sec mini">📷 ' + (fotoPrev ? "Cambiar foto" : "Subir foto") + '<input type="file" accept="image/*" data-it-upload-c="' + ci + '" data-it-upload-i="' + ii + '"></label>' +
          '<input class="it-foto-url" type="text" aria-label="URL de foto del plato" placeholder="Foto opcional (URL o subir archivo)" data-c="' + ci + '" data-i="' + ii + '" data-f="foto" value="' + esc(i.foto || "") + '">' +
          (fotoPrev ? '<button type="button" class="mini peligro" data-a="delFotoIt" data-c="' + ci + '" data-i="' + ii + '">Quitar foto</button>' : "") +
        "</div>";

        return '<div class="it' + (i.oculto ? " oc" : "") + (i.agotadoHoy ? " agotado" : "") + '">' +
          '<input aria-label="Nombre plato" data-c="' + ci + '" data-i="' + ii + '" data-f="n" value="' + esc(i.n) + '">' +
          preciosHtml +
          '<textarea aria-label="Descripción" data-c="' + ci + '" data-i="' + ii + '" data-f="d">' + esc(i.d) + "</textarea>" +
          fotoHtml +
          '<div class="it-tags">' + tagsHtml + "</div>" +
          '<div class="it-acc">' +
            '<button type="button" class="mini' + (i.agotadoHoy ? " agotado-on" : "") + '" data-a="agotIt" data-c="' + ci + '" data-i="' + ii + '">' + (i.agotadoHoy ? "✕ Agotado hoy" : "Agotado hoy") + "</button>" +
            '<button type="button" class="mini" data-a="upIt" data-c="' + ci + '" data-i="' + ii + '"' + (ii === 0 ? " disabled" : "") + ' title="Subir plato">↑</button>' +
            '<button type="button" class="mini" data-a="dnIt" data-c="' + ci + '" data-i="' + ii + '"' + (ii === c.items.length - 1 ? " disabled" : "") + ' title="Bajar plato">↓</button>' +
            '<button type="button" class="mini" data-a="ocIt" data-c="' + ci + '" data-i="' + ii + '">' + (i.oculto ? "Mostrar" : "Ocultar") + "</button>" +
            '<button type="button" class="mini peligro" data-a="delIt" data-c="' + ci + '" data-i="' + ii + '">Borrar</button>' +
          "</div></div>";
      }).join("");

      body = '<div class="cat-body">' + itemsHtml +
        '<div style="margin-top:8px"><button type="button" class="sec" data-a="addIt" data-c="' + ci + '">+ Añadir plato</button></div></div>';
    }

    return '<div class="cat' + (c.oculto ? " oc" : "") + (!abierta ? " plegada" : "") + '" data-cat-box="' + esc(c.id) + '">' + head + body + "</div>";
  }).join("");
}

function renderFunc() {
  $("#chkDesplegables").checked = !!(D.preferencias && D.preferencias.categoriasDesplegables);

  $("#listaEtiquetas").innerHTML = D.etiquetas.map((et, idx) => {
    const col = et.color || "#e8772e";
    const clara = esColorClaro(col) ? " tag-clara" : "";
    return '<div class="et-row">' +
      '<input type="text" aria-label="Nombre etiqueta" data-et-idx="' + idx + '" data-et-f="nombre" value="' + esc(et.nombre) + '" maxlength="32">' +
      '<input type="color" aria-label="Color etiqueta" class="color-in" data-et-idx="' + idx + '" data-et-f="color" value="' + esc(col) + '">' +
      '<span class="et-preview' + clara + '" style="background:' + esc(col) + '">' + esc(et.nombre) + "</span>" +
      '<button type="button" class="mini peligro" data-a="delEt" data-et-idx="' + idx + '">Borrar</button>' +
    "</div>";
  }).join("");

  $("#autoEtiqueta").innerHTML = D.etiquetas.map(et =>
    '<option value="' + esc(et.id) + '">' + esc(et.nombre) + "</option>"
  ).join("");

  const autos = D.categorias.map((c, ci) => ({ c, ci })).filter(x => x.c.tipo === "auto");
  $("#listaAutos").innerHTML = autos.length
    ? autos.map(({ c, ci }) => {
        const et = D.etiquetas.find(e => e.id === c.etiquetaId);
        const cnt = contarPlatosEtiqueta(c.etiquetaId);
        return '<div class="auto-row">' +
          '<b style="flex:1">' + esc(c.t) + '</b>' +
          '<span class="cat-meta">Etiqueta: ' + esc(et ? et.nombre : "—") + " · " + cnt + " platos</span>" +
          '<button type="button" class="mini" data-a="upCat" data-c="' + ci + '"' + (ci === 0 ? " disabled" : "") + '>↑</button>' +
          '<button type="button" class="mini" data-a="dnCat" data-c="' + ci + '"' + (ci === D.categorias.length - 1 ? " disabled" : "") + '>↓</button>' +
          '<button type="button" class="mini peligro" data-a="delCat" data-c="' + ci + '">Borrar</button>' +
        "</div>";
      }).join("")
    : '<p class="ayuda" style="margin:6px 0 0">Aún no has creado ninguna categoría automática.</p>';
}

function renderGuardados() {
  if (!guardados.length) {
    $("#listaGuardados").innerHTML = '<p class="ayuda">Cargando copias…</p>';
    return;
  }
  $("#listaGuardados").innerHTML = guardados.map(g =>
    '<div class="guard-row">' +
      '<div class="guard-info">' +
        '<div class="guard-name">' + esc(g.nombre) + (g.protegido ? ' <span class="badge-prot">Protegida</span>' : "") + "</div>" +
        '<div class="guard-date">🕒 ' + esc(g.fecha) + " (hora de Madrid)</div>" +
      "</div>" +
      '<div class="row">' +
        '<button type="button" class="sec mini" data-a="restGuard" data-gid="' + esc(g.id) + '" data-gname="' + esc(g.nombre) + '">↺ Restaurar</button>' +
        (g.protegido ? "" : '<button type="button" class="peligro mini" data-a="delGuard" data-gid="' + esc(g.id) + '" data-gname="' + esc(g.nombre) + '">Borrar</button>') +
      "</div>" +
    "</div>"
  ).join("");
}

function renderTodo() {
  renderLocal();
  renderBanners();
  renderCarta();
  renderFunc();
  renderGuardados();
  if (tabActiva === "local") renderQrPreview();
}

// --- MÓDULO QR (100% LOCAL) ---
async function renderQrPreview() {
  const cv = $("#qrPreview");
  if (!cv || !window.QRCode) return;
  try {
    await window.QRCode.toCanvas(cv, PUBLIC_URL, {
      width: 220,
      margin: 2,
      color: { dark: "#111111", light: "#FFFFFF" }
    });
  } catch (e) {
    console.error("Error QR preview", e);
  }
}

async function generarCanvasCartelQr() {
  const W = 1080, H = 1350;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");

  ctx.fillStyle = "#111111";
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "#c82333";
  ctx.lineWidth = 8;
  ctx.strokeRect(36, 36, W - 72, H - 72);
  ctx.strokeStyle = "#d96528";
  ctx.lineWidth = 3;
  ctx.strokeRect(54, 54, W - 108, H - 108);

  const nombre = (D && D.local && D.local.nombre) ? D.local.nombre : "Pizzería La Tentación";
  ctx.fillStyle = "#e8772e";
  ctx.font = "700 62px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(nombre, W / 2, 165);

  ctx.fillStyle = "#f6f1ea";
  ctx.font = "700 38px Inter, Arial, sans-serif";
  ctx.fillText("ESCANEA PARA VER LA CARTA", W / 2, 240);

  ctx.fillStyle = "#b5aaa0";
  ctx.font = "400 26px Inter, Arial, sans-serif";
  ctx.fillText("Pizzas · Hamburguesas · Entrantes · Postres", W / 2, 290);

  const qrSize = 620;
  const boxPad = 36;
  const boxSize = qrSize + boxPad * 2;
  const bx = (W - boxSize) / 2;
  const by = 340;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(bx, by, boxSize, boxSize);

  const qrCv = document.createElement("canvas");
  await window.QRCode.toCanvas(qrCv, PUBLIC_URL, {
    width: qrSize,
    margin: 2,
    color: { dark: "#111111", light: "#FFFFFF" }
  });
  ctx.drawImage(qrCv, bx + boxPad, by + boxPad, qrSize, qrSize);

  ctx.fillStyle = "#f6f1ea";
  ctx.font = "600 26px Inter, Arial, sans-serif";
  ctx.fillText(PUBLIC_URL.replace(/^https?:\/\//, "").replace(/\/$/, ""), W / 2, 1110);

  const tel = (D && D.local && D.local.telefono) ? "Pedidos: " + D.local.telefono : "";
  if (tel) {
    ctx.fillStyle = "#e8772e";
    ctx.font = "700 32px Inter, Arial, sans-serif";
    ctx.fillText(tel, W / 2, 1170);
  }

  ctx.fillStyle = "#888078";
  ctx.font = "400 20px Inter, Arial, sans-serif";
  ctx.fillText("Carta digital actualizada en tiempo real", W / 2, 1245);

  return cv;
}

function descargarBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// --- API GUARDADOS ---
async function asegurarOriginalEnKv() {
  try {
    const ini = await (await fetch("../data/carta.json", { cache: "no-store" })).json();
    const r = await fetch(API + "/api/guardados/asegurar-original", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok() },
      body: JSON.stringify({ carta: ini })
    });
    if (r.ok) {
      const j = await r.json();
      if (Array.isArray(j.guardados)) { guardados = j.guardados; renderGuardados(); }
    }
  } catch (e) {}
}

async function cargarGuardados() {
  try {
    const r = await fetch(API + "/api/guardados", {
      headers: { Authorization: "Bearer " + tok() },
      cache: "no-store"
    });
    const j = await r.json();
    if (r.status === 401) { salir(); $("#err").textContent = j.error; return; }
    if (r.ok && Array.isArray(j.guardados)) {
      guardados = j.guardados;
      renderGuardados();
    }
  } catch (e) {
    msg("No se pudieron cargar los guardados", false);
  }
}

async function guardarCarta(data) {
  const r = await fetch(API + "/api/carta", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok() },
    body: JSON.stringify(data)
  });
  const j = await r.json();
  if (r.status === 401) { salir(); $("#err").textContent = j.error; return false; }
  if (!r.ok) { msg(j.error || "Error al guardar", false); return false; }
  msg("✓ Guardado: ya se ve en la carta");
  return true;
}

// --- EVENTOS ---
document.addEventListener("input", e => {
  const t = e.target;
  if (t.id === "buscadorPanel") {
    filtroPanel = t.value;
    renderCarta();
    return;
  }
  if (t.id === "txtMensajeCerrado") {
    D.local.mensajeCerrado = t.value;
    marcarPendiente();
    return;
  }
  if (t.dataset.red != null) {
    D.local.redes = D.local.redes || {};
    D.local.redes[t.dataset.red] = t.value.trim();
    marcarPendiente();
    return;
  }
  if (t.dataset.horDia != null) {
    const key = t.dataset.horDia;
    const trIdx = Number(t.dataset.horTr);
    const f = t.dataset.horF;
    const cfg = D.local.horariosSemana[key];
    if (cfg && cfg.tramos[trIdx]) {
      cfg.tramos[trIdx][f] = t.value;
      sincronizarHorarioResumen();
      marcarPendiente();
    }
    return;
  }
  if (t.dataset.bIdx != null) {
    const bi = Number(t.dataset.bIdx);
    const f = t.dataset.bF;
    D.banners[bi][f] = t.value;
    if (f === "img") {
      const wrap = t.closest(".banner-card")?.querySelector(".banner-prev-wrap");
      const src = resolverImgPreview(t.value);
      if (wrap) wrap.innerHTML = src ? '<img src="' + esc(src) + '" alt="Vista previa">' : "<span>Sin imagen todavía</span>";
    }
    marcarPendiente();
    return;
  }
  if (t.dataset.etIdx != null) {
    const idx = Number(t.dataset.etIdx);
    D.etiquetas[idx][t.dataset.etF] = t.value;
    const prev = t.closest(".et-row")?.querySelector(".et-preview");
    if (prev) {
      prev.textContent = D.etiquetas[idx].nombre;
      prev.style.background = D.etiquetas[idx].color;
      prev.classList.toggle("tag-clara", esColorClaro(D.etiquetas[idx].color));
    }
    marcarPendiente();
    return;
  }
  const v = t.type === "number" ? (t.value === "" ? null : Number(t.value)) : t.value;
  if (t.dataset.l) {
    D.local[t.dataset.l] = v;
    marcarPendiente();
    return;
  }
  if (t.dataset.c == null) return;
  const c = D.categorias[Number(t.dataset.c)];
  if (!c) return;
  if (t.dataset.i != null) {
    c.items[Number(t.dataset.i)][t.dataset.f] = v;
  } else {
    c[t.dataset.f] = v;
    if (t.dataset.f === "tipo" || t.dataset.f === "etiquetaId") {
      renderCarta();
      renderFunc();
      renderBanners();
    }
  }
  marcarPendiente();
});

document.addEventListener("change", async e => {
  const t = e.target;
  if (t.id === "chkCerradoHoy") {
    D.local.cerradoHoy = t.checked;
    marcarPendiente();
    return;
  }
  if (t.id === "chkDesplegables") {
    D.preferencias.categoriasDesplegables = t.checked;
    marcarPendiente();
    return;
  }
  if (t.dataset.horModo != null) {
    const key = t.dataset.horModo;
    const modo = t.value;
    if (modo === "cerrado") {
      D.local.horariosSemana[key] = { cerrado: true, tramos: [] };
    } else if (modo === "unico") {
      const prev = D.local.horariosSemana[key]?.tramos?.[0] || { desde: "19:00", hasta: "00:00" };
      D.local.horariosSemana[key] = { cerrado: false, tramos: [{ desde: prev.desde, hasta: prev.hasta }] };
    } else {
      const p1 = D.local.horariosSemana[key]?.tramos?.[0] || { desde: "13:00", hasta: "16:00" };
      const p2 = D.local.horariosSemana[key]?.tramos?.[1] || { desde: "19:30", hasta: "00:00" };
      D.local.horariosSemana[key] = {
        cerrado: false,
        tramos: [{ desde: p1.desde, hasta: p1.hasta }, { desde: p2.desde, hasta: p2.hasta }]
      };
    }
    renderHorarios();
    marcarPendiente();
    return;
  }
  if (t.dataset.bUpload != null && t.files && t.files[0]) {
    const bi = Number(t.dataset.bUpload);
    try {
      const url = await subirImagenOptimizada(t.files[0], 1280, 0.85);
      if (url) {
        D.banners[bi].img = url;
        renderBanners();
      }
    } catch (err) {
      msg(err.message || "Error al procesar la imagen", false);
    }
    return;
  }
  if (t.dataset.itUploadC != null && t.files && t.files[0]) {
    const ci = Number(t.dataset.itUploadC);
    const ii = Number(t.dataset.itUploadI);
    try {
      const url = await subirImagenOptimizada(t.files[0], 800, 0.82);
      if (url) {
        D.categorias[ci].items[ii].foto = url;
        renderCarta();
      }
    } catch (err) {
      msg(err.message || "Error al procesar la foto", false);
    }
    return;
  }
  if (t.dataset.bIdx != null && t.tagName === "SELECT") {
    D.banners[Number(t.dataset.bIdx)][t.dataset.bF] = t.value;
    marcarPendiente();
    return;
  }
  if (t.dataset.tagId != null) {
    const ci = Number(t.dataset.tagC);
    const ii = Number(t.dataset.tagI);
    const eid = t.dataset.tagId;
    const item = D.categorias[ci].items[ii];
    item.etiquetas = Array.isArray(item.etiquetas) ? item.etiquetas : [];
    if (t.checked) {
      if (!item.etiquetas.includes(eid)) item.etiquetas.push(eid);
    } else {
      item.etiquetas = item.etiquetas.filter(x => x !== eid);
    }
    t.closest(".tag-chk")?.classList.toggle("on", t.checked);
    renderFunc();
    marcarPendiente();
  }
});

document.addEventListener("click", async e => {
  const tabBtn = e.target.closest(".ntab");
  if (tabBtn) { cambiarTab(tabBtn.dataset.tab); return; }

  const b = e.target.closest("[data-a]");
  if (!b) return;
  const a = b.dataset.a;

  // Acciones de banners
  if (a === "togBanner") {
    const bi = Number(b.dataset.b);
    D.banners[bi].activo = !D.banners[bi].activo;
    renderBanners();
    marcarPendiente();
    return;
  }
  if (a === "upBanner" || a === "dnBanner") {
    const bi = Number(b.dataset.b);
    const dest = a === "upBanner" ? bi - 1 : bi + 1;
    if (dest < 0 || dest >= D.banners.length) return;
    [D.banners[bi], D.banners[dest]] = [D.banners[dest], D.banners[bi]];
    renderBanners();
    marcarPendiente();
    return;
  }
  if (a === "delBanner") {
    const bi = Number(b.dataset.b);
    if (!confirm("¿Borrar este banner?")) return;
    D.banners.splice(bi, 1);
    renderBanners();
    marcarPendiente();
    return;
  }

  // Acciones de foto de plato
  if (a === "delFotoIt") {
    const c = D.categorias[Number(b.dataset.c)];
    c.items[Number(b.dataset.i)].foto = "";
    renderCarta();
    marcarPendiente();
    return;
  }

  if (a === "foldCat") {
    const id = b.dataset.id;
    if (abiertasPanel.has(id)) abiertasPanel.delete(id);
    else abiertasPanel.add(id);
    renderCarta();
    return;
  }

  if (a === "upCat" || a === "dnCat") {
    const ci = Number(b.dataset.c);
    const dest = a === "upCat" ? ci - 1 : ci + 1;
    if (dest < 0 || dest >= D.categorias.length) return;
    [D.categorias[ci], D.categorias[dest]] = [D.categorias[dest], D.categorias[ci]];
    renderCarta();
    renderFunc();
    renderBanners();
    marcarPendiente();
    return;
  }

  if (a === "ocCat") {
    const c = D.categorias[Number(b.dataset.c)];
    c.oculto = !c.oculto;
    renderCarta();
    renderFunc();
    marcarPendiente();
    return;
  }

  if (a === "delCat") {
    const ci = Number(b.dataset.c);
    const c = D.categorias[ci];
    if (!confirm("¿Borrar la categoría «" + c.t + "»?")) return;
    D.categorias.splice(ci, 1);
    renderCarta();
    renderFunc();
    renderBanners();
    marcarPendiente();
    return;
  }

  if (a === "addIt") {
    const c = D.categorias[Number(b.dataset.c)];
    c.items.push(c.tipo === "pizza"
      ? { n: "Nuevo plato", m: null, f: null, d: "", oculto: false, agotadoHoy: false, etiquetas: [], foto: "" }
      : { n: "Nuevo plato", p: null, d: "", oculto: false, agotadoHoy: false, etiquetas: [], foto: "" });
    abiertasPanel.add(c.id);
    renderCarta();
    marcarPendiente();
    return;
  }

  if (a === "agotIt") {
    const c = D.categorias[Number(b.dataset.c)];
    const i = c.items[Number(b.dataset.i)];
    i.agotadoHoy = !i.agotadoHoy;
    renderCarta();
    marcarPendiente();
    return;
  }

  if (a === "upIt" || a === "dnIt") {
    const c = D.categorias[Number(b.dataset.c)];
    const ii = Number(b.dataset.i);
    const dest = a === "upIt" ? ii - 1 : ii + 1;
    if (dest < 0 || dest >= c.items.length) return;
    [c.items[ii], c.items[dest]] = [c.items[dest], c.items[ii]];
    renderCarta();
    marcarPendiente();
    return;
  }

  if (a === "ocIt") {
    const c = D.categorias[Number(b.dataset.c)];
    const i = c.items[Number(b.dataset.i)];
    i.oculto = !i.oculto;
    renderCarta();
    renderFunc();
    marcarPendiente();
    return;
  }

  if (a === "delIt") {
    const c = D.categorias[Number(b.dataset.c)];
    const ii = Number(b.dataset.i);
    if (!confirm("¿Borrar «" + c.items[ii].n + "»?")) return;
    c.items.splice(ii, 1);
    renderCarta();
    renderFunc();
    marcarPendiente();
    return;
  }

  if (a === "delEt") {
    const idx = Number(b.dataset.etIdx);
    const et = D.etiquetas[idx];
    if (!confirm("¿Borrar la etiqueta «" + et.nombre + "»? Se quitará de los platos que la tengan.")) return;
    D.etiquetas.splice(idx, 1);
    for (const c of D.categorias) {
      if (c.tipo === "auto" && c.etiquetaId === et.id) c.etiquetaId = D.etiquetas[0]?.id || "";
      for (const i of c.items) {
        i.etiquetas = (i.etiquetas || []).filter(x => x !== et.id);
      }
    }
    renderFunc();
    renderCarta();
    marcarPendiente();
    return;
  }

  if (a === "restGuard") {
    const gid = b.dataset.gid;
    const gname = b.dataset.gname;
    if (!confirm("¿Restaurar la copia «" + gname + "»? Sustituirá la carta publicada actualmente.")) return;
    const r = await fetch(API + "/api/guardados/" + encodeURIComponent(gid) + "/restaurar", {
      method: "POST",
      headers: { Authorization: "Bearer " + tok() }
    });
    const j = await r.json();
    if (r.status === 401) { salir(); $("#err").textContent = j.error; return; }
    if (!r.ok) { msg(j.error || "Error al restaurar", false); return; }
    D = normalizar(j.carta);
    abiertasPanel = new Set(D.categorias.length ? [D.categorias[0].id] : []);
    renderTodo();
    msg("✓ Copia «" + gname + "» restaurada y publicada");
    return;
  }

  if (a === "delGuard") {
    const gid = b.dataset.gid;
    const gname = b.dataset.gname;
    if (!confirm("¿Borrar la copia «" + gname + "»?")) return;
    const r = await fetch(API + "/api/guardados/" + encodeURIComponent(gid), {
      method: "DELETE",
      headers: { Authorization: "Bearer " + tok() }
    });
    const j = await r.json();
    if (r.status === 401) { salir(); $("#err").textContent = j.error; return; }
    if (!r.ok) { msg(j.error || "Error al borrar", false); return; }
    guardados = j.guardados || [];
    renderGuardados();
    msg("✓ Copia «" + gname + "» borrada");
  }
});

$("#btnAddBanner").onclick = () => {
  D.banners.push({
    id: "banner-" + Date.now(),
    img: "",
    alt: "",
    categoriaId: "",
    activo: true
  });
  renderBanners();
  marcarPendiente();
};

$("#plegarTodas").onclick = () => { abiertasPanel.clear(); renderCarta(); };
$("#desplegarTodas").onclick = () => { D.categorias.forEach(c => abiertasPanel.add(c.id)); renderCarta(); };

$("#addCat").onclick = () => {
  const id = "cat" + Date.now();
  D.categorias.push({ id, t: "Nueva categoría", tipo: "simple", oculto: false, items: [] });
  abiertasPanel.add(id);
  renderCarta();
  renderBanners();
  marcarPendiente();
};

$("#btnAddEt").onclick = () => {
  const nombre = $("#nuevaEtNombre").value.trim();
  if (!nombre) { msg("Escribe un nombre para la etiqueta", false); return; }
  const color = $("#nuevaEtColor").value || "#e8772e";
  const slug = norm(nombre).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || ("et" + Date.now());
  const id = D.etiquetas.some(e => e.id === slug) ? slug + "-" + Date.now().toString().slice(-3) : slug;
  D.etiquetas.push({ id, nombre, color });
  $("#nuevaEtNombre").value = "";
  renderFunc();
  renderCarta();
  marcarPendiente();
};

$("#btnAddAuto").onclick = () => {
  const nombre = $("#autoNombre").value.trim();
  const etiquetaId = $("#autoEtiqueta").value;
  if (!nombre) { msg("Escribe un nombre para la categoría automática", false); return; }
  if (!etiquetaId) { msg("Crea primero una etiqueta", false); return; }
  const id = "auto_" + Date.now();
  D.categorias.unshift({ id, t: nombre, tipo: "auto", etiquetaId, oculto: false, items: [] });
  $("#autoNombre").value = "";
  renderFunc();
  renderCarta();
  renderBanners();
  marcarPendiente();
  msg("Categoría automática añadida al principio (pulsa Guardar cambios)", false);
};

$("#btnCrearGuardado").onclick = async () => {
  const nombre = $("#nombreGuardado").value.trim();
  if (!nombre) { msg("Pon un nombre a la copia antes de guardar", false); return; }
  const r = await fetch(API + "/api/guardados", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok() },
    body: JSON.stringify({ nombre, carta: D })
  });
  const j = await r.json();
  if (r.status === 401) { salir(); $("#err").textContent = j.error; return; }
  if (!r.ok) { msg(j.error || "Error al guardar copia", false); return; }
  $("#nombreGuardado").value = "";
  guardados = j.guardados || [];
  renderGuardados();
  msg("✓ Copia «" + nombre + "» guardada");
};

$("#btnCopiarQr").onclick = async () => {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(PUBLIC_URL);
    } else {
      const ta = document.createElement("textarea");
      ta.value = PUBLIC_URL;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    $("#qrMsg").textContent = "✓ Enlace copiado al portapapeles";
  } catch (e) {
    $("#qrMsg").textContent = "Copia manual: " + PUBLIC_URL;
  }
};

$("#btnDescargarJpg").onclick = async () => {
  $("#qrMsg").textContent = "Generando imagen JPG…";
  const cv = await generarCanvasCartelQr();
  const dataUrl = cv.toDataURL("image/jpeg", 0.93);
  const bytes = window.PdfQr.dataUrlABytes(dataUrl);
  descargarBlob(new Blob([bytes], { type: "image/jpeg" }), "qr-pizzeria-la-tentacion.jpg");
  $("#qrMsg").textContent = "✓ Cartel JPG descargado";
};

$("#btnDescargarPdf").onclick = async () => {
  $("#qrMsg").textContent = "Generando cartel PDF A4…";
  const cv = await generarCanvasCartelQr();
  const dataUrl = cv.toDataURL("image/jpeg", 0.93);
  const jpegBytes = window.PdfQr.dataUrlABytes(dataUrl);
  const pdfBytes = window.PdfQr.crearPdfConJpeg(jpegBytes, cv.width, cv.height);
  descargarBlob(new Blob([pdfBytes], { type: "application/pdf" }), "cartel-qr-pizzeria-la-tentacion.pdf");
  $("#qrMsg").textContent = "✓ Cartel PDF listo para imprimir descargado";
};

$("#guardar").onclick = () => guardarCarta(D);

async function abrir() {
  let r = await fetch(API + "/api/carta", { cache: "no-store" });
  D = normalizar(r.ok ? await r.json() : await (await fetch("../data/carta.json", { cache: "no-store" })).json());
  abiertasPanel = new Set(D.categorias.length ? [D.categorias[0].id] : []);
  $("#login").hidden = true;
  $("#ed").hidden = false;
  $("#salir").hidden = false;
  renderTodo();
  await asegurarOriginalEnKv();
}

function salir() {
  localStorage.removeItem("tk");
  sessionStorage.removeItem("tk");
  $("#ed").hidden = true;
  $("#login").hidden = false;
  $("#salir").hidden = true;
}
$("#salir").onclick = salir;

$("#fl").onsubmit = async e => {
  e.preventDefault();
  $("#err").textContent = "";
  const mantener = !!($("#chkMantener") && $("#chkMantener").checked);
  try {
    const r = await fetch(API + "/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usuario: $("#u").value.trim(), password: $("#pw").value, mantener })
    });
    const j = await r.json();
    if (!r.ok) {
      $("#err").textContent = j.error + (j.restantes != null ? " Intentos restantes: " + j.restantes : "");
      return;
    }
    if (mantener) {
      localStorage.setItem("tk", j.token);
      sessionStorage.removeItem("tk");
    } else {
      sessionStorage.setItem("tk", j.token);
      localStorage.removeItem("tk");
    }
    $("#pw").value = "";
    abrir();
  } catch (x) {
    $("#err").textContent = "No se pudo conectar. Inténtalo de nuevo.";
  }
};

if (tok()) abrir();
