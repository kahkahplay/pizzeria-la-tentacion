const API = "https://pizzeria-la-tentacion-api.kk-digital-studio.workers.dev";
const PUBLIC_URL = "https://kahkahplay.github.io/pizzeria-la-tentacion/";
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const tok = () => sessionStorage.getItem("tk");

const ETIQUETAS_DEF = [
  { id: "recomendada", nombre: "Recomendada", color: "#e8772e" },
  { id: "oferta", nombre: "Oferta", color: "#c82333" },
  { id: "mas-vendidas", nombre: "Más vendidas", color: "#d49b1a" },
  { id: "novedad", nombre: "Novedad", color: "#2b8a57" },
  { id: "picante", nombre: "Picante", color: "#d9381e" },
  { id: "vegetariana", nombre: "Vegetariana", color: "#3d9970" }
];

const LF = [
  ["nombre", "Nombre del local"],
  ["telefono", "Teléfono"],
  ["whatsapp", "WhatsApp (con prefijo, ej. 34621188539)"],
  ["direccion", "Dirección"],
  ["horario", "Horario habitual (texto)"],
  ["apertura", "Hora apertura (0-24)", "number"],
  ["cierre", "Hora cierre (24 = medianoche)", "number"],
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

function normalizar(d) {
  d = d || {};
  d.version = 2;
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

function renderLocal() {
  $("#chkCerradoHoy").checked = !!D.local.cerradoHoy;
  $("#txtMensajeCerrado").value = D.local.mensajeCerrado || "";
  $("#local").innerHTML = LF.map(([k, l, t]) =>
    '<label>' + l + '<input data-l="' + k + '" type="' + (t || "text") + '" step="0.01" value="' + esc(D.local[k]) + '"></label>'
  ).join("");
  $("#qrUrl").textContent = PUBLIC_URL;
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
          ? '<input aria-label="Precio mediana" class="pm" type="number" step="0.01" data-c="' + ci + '" data-i="' + ii + '" data-f="m" value="' + (i.m ?? "") + '">' +
            '<input aria-label="Precio familiar" type="number" step="0.01" data-c="' + ci + '" data-i="' + ii + '" data-f="f" value="' + (i.f ?? "") + '">'
          : '<input aria-label="Precio" class="pm" type="number" step="0.01" data-c="' + ci + '" data-i="' + ii + '" data-f="p" value="' + (i.p ?? "") + '"><span></span>';

        const tagsHtml = D.etiquetas.map(et => {
          const on = (i.etiquetas || []).includes(et.id);
          return '<label class="tag-chk' + (on ? " on" : "") + '" style="--tc:' + esc(et.color) + '">' +
            '<input type="checkbox" data-tag-c="' + ci + '" data-tag-i="' + ii + '" data-tag-id="' + esc(et.id) + '"' + (on ? " checked" : "") + ">" +
            esc(et.nombre) + "</label>";
        }).join("");

        return '<div class="it' + (i.oculto ? " oc" : "") + (i.agotadoHoy ? " agotado" : "") + '">' +
          '<input aria-label="Nombre plato" data-c="' + ci + '" data-i="' + ii + '" data-f="n" value="' + esc(i.n) + '">' +
          preciosHtml +
          '<textarea aria-label="Descripción" data-c="' + ci + '" data-i="' + ii + '" data-f="d">' + esc(i.d) + "</textarea>" +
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

  $("#listaEtiquetas").innerHTML = D.etiquetas.map((et, idx) =>
    '<div class="et-row">' +
      '<input type="text" aria-label="Nombre etiqueta" data-et-idx="' + idx + '" data-et-f="nombre" value="' + esc(et.nombre) + '" maxlength="32">' +
      '<input type="color" aria-label="Color etiqueta" class="color-in" data-et-idx="' + idx + '" data-et-f="color" value="' + esc(et.color || "#e8772e") + '">' +
      '<span class="et-preview" style="background:' + esc(et.color || "#e8772e") + '">' + esc(et.nombre) + "</span>" +
      '<button type="button" class="mini peligro" data-a="delEt" data-et-idx="' + idx + '">Borrar</button>' +
    "</div>"
  ).join("");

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

  // Fondo pizarra oscura
  ctx.fillStyle = "#111111";
  ctx.fillRect(0, 0, W, H);

  // Marco doble rojo y naranja
  ctx.strokeStyle = "#c82333";
  ctx.lineWidth = 8;
  ctx.strokeRect(36, 36, W - 72, H - 72);
  ctx.strokeStyle = "#d96528";
  ctx.lineWidth = 3;
  ctx.strokeRect(54, 54, W - 108, H - 108);

  // Título del local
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

  // Caja blanca para QR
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

  // Pie del cartel con URL y teléfono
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
  if (t.dataset.etIdx != null) {
    const idx = Number(t.dataset.etIdx);
    D.etiquetas[idx][t.dataset.etF] = t.value;
    const prev = t.closest(".et-row")?.querySelector(".et-preview");
    if (prev) {
      prev.textContent = D.etiquetas[idx].nombre;
      prev.style.background = D.etiquetas[idx].color;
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
    }
  }
  marcarPendiente();
});

document.addEventListener("change", e => {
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
    marcarPendiente();
    return;
  }

  if (a === "addIt") {
    const c = D.categorias[Number(b.dataset.c)];
    c.items.push(c.tipo === "pizza"
      ? { n: "Nuevo plato", m: 0, f: 0, d: "", oculto: false, agotadoHoy: false, etiquetas: [] }
      : { n: "Nuevo plato", p: 0, d: "", oculto: false, agotadoHoy: false, etiquetas: [] });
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

$("#plegarTodas").onclick = () => { abiertasPanel.clear(); renderCarta(); };
$("#desplegarTodas").onclick = () => { D.categorias.forEach(c => abiertasPanel.add(c.id)); renderCarta(); };

$("#addCat").onclick = () => {
  const id = "cat" + Date.now();
  D.categorias.push({ id, t: "Nueva categoría", tipo: "simple", oculto: false, items: [] });
  abiertasPanel.add(id);
  renderCarta();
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
  sessionStorage.removeItem("tk");
  $("#ed").hidden = true;
  $("#login").hidden = false;
  $("#salir").hidden = true;
}
$("#salir").onclick = salir;

$("#fl").onsubmit = async e => {
  e.preventDefault();
  $("#err").textContent = "";
  try {
    const r = await fetch(API + "/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usuario: $("#u").value.trim(), password: $("#pw").value })
    });
    const j = await r.json();
    if (!r.ok) {
      $("#err").textContent = j.error + (j.restantes != null ? " Intentos restantes: " + j.restantes : "");
      return;
    }
    sessionStorage.setItem("tk", j.token);
    $("#pw").value = "";
    abrir();
  } catch (x) {
    $("#err").textContent = "No se pudo conectar. Inténtalo de nuevo.";
  }
};

if (tok()) abrir();
