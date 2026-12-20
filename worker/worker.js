const ORIGINS = ["https://kahkahplay.github.io", "http://localhost:8080", "http://127.0.0.1:8080"];
const MAX_TRIES = 5, LOCK = 900, TTL = 2 * 3600;
const MAX_GUARDADOS = 30;
const ORIGINAL_ID = "original";

function cors(req) {
  const o = req.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0],
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Vary": "Origin"
  };
}

const j = (req, b, s = 200) => new Response(JSON.stringify(b), {
  status: s,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors(req) }
});

const enc = new TextEncoder();
const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a)));
const ub64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function pbkdf2(pw, salt) {
  const k = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return b64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, k, 256));
}

async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(await crypto.subtle.sign("HMAC", k, enc.encode(msg))).replace(/[+/=]/g, c => ({ "+": "-", "/": "_", "=": "" }[c]));
}

function eq(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function okToken(env, req) {
  const t = (req.headers.get("Authorization") || "").replace("Bearer ", "");
  const [p, s] = t.split(".");
  if (!p || !s) return false;
  if (!eq(await hmac(env.TOKEN_SECRET, p), s)) return false;
  try {
    const d = JSON.parse(atob(p));
    return d.exp > Date.now() / 1000;
  } catch {
    return false;
  }
}

function fechaMadrid() {
  const fmt = new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
  return fmt.format(new Date()).replace(",", " ·");
}

async function leerIndice(env) {
  const raw = await env.CARTA.get("guardados:index");
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

async function asegurarOriginal(env, cartaFallback) {
  let idx = await leerIndice(env);
  const existeMeta = idx.find(x => x.id === ORIGINAL_ID);
  const existeData = await env.CARTA.get("guardado:" + ORIGINAL_ID);
  if (!existeData) {
    const base = cartaFallback || await env.CARTA.get("carta");
    if (base) {
      await env.CARTA.put("guardado:" + ORIGINAL_ID, typeof base === "string" ? base : JSON.stringify(base));
    }
  }
  if (!existeMeta) {
    const entry = {
      id: ORIGINAL_ID,
      nombre: "Carta original",
      fecha: fechaMadrid(),
      protegido: true
    };
    idx.push(entry);
    await env.CARTA.put("guardados:index", JSON.stringify(idx));
  }
  return idx;
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });

    // Carta pública
    if (u.pathname === "/api/carta" && req.method === "GET") {
      const v = await env.CARTA.get("carta");
      return v
        ? new Response(v, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors(req) } })
        : j(req, { vacia: true }, 404);
    }

    // Login
    if (u.pathname === "/api/login" && req.method === "POST") {
      const ip = req.headers.get("CF-Connecting-IP") || "x";
      const fk = "fail:" + ip;
      const n = parseInt(await env.CARTA.get(fk) || "0", 10);
      if (n >= MAX_TRIES) return j(req, { error: "Demasiados intentos. Espera 15 minutos." }, 429);
      let b = {};
      try { b = await req.json(); } catch {}
      const [salt, hash] = env.PASS_HASH.split(":");
      const h = await pbkdf2(String(b.password || ""), ub64(salt));
      if (String(b.usuario || "") === env.ADMIN_USER && eq(h, hash)) {
        await env.CARTA.delete(fk);
        const p = btoa(JSON.stringify({ u: env.ADMIN_USER, exp: Math.floor(Date.now() / 1000) + TTL }));
        return j(req, { token: p + "." + await hmac(env.TOKEN_SECRET, p), expira: TTL });
      }
      await env.CARTA.put(fk, String(n + 1), { expirationTtl: LOCK });
      return j(req, { error: "Usuario o contraseña incorrectos.", restantes: MAX_TRIES - n - 1 }, 401);
    }

    // Guardar carta
    if (u.pathname === "/api/carta" && req.method === "PUT") {
      if (!await okToken(env, req)) return j(req, { error: "Sesión caducada. Vuelve a entrar." }, 401);
      const t = await req.text();
      if (t.length > 350000) return j(req, { error: "Demasiado grande" }, 413);
      let d;
      try { d = JSON.parse(t); } catch { return j(req, { error: "JSON no válido" }, 400); }
      if (!d.local || !Array.isArray(d.categorias)) return j(req, { error: "Formato no válido" }, 400);
      d.actualizado = new Date().toISOString();
      await env.CARTA.put("carta", JSON.stringify(d));
      return j(req, { ok: true, actualizado: d.actualizado });
    }

    // --- GUARDADOS (protegidos con token) ---
    if (u.pathname.startsWith("/api/guardados")) {
      if (!await okToken(env, req)) return j(req, { error: "Sesión caducada. Vuelve a entrar." }, 401);

      // GET /api/guardados
      if (u.pathname === "/api/guardados" && req.method === "GET") {
        const idx = await asegurarOriginal(env, null);
        return j(req, { guardados: idx });
      }

      // POST /api/guardados/asegurar-original (inicializa Carta original si aún no existe en KV)
      if (u.pathname === "/api/guardados/asegurar-original" && req.method === "POST") {
        let b = {};
        try { b = await req.json(); } catch {}
        const existeData = await env.CARTA.get("guardado:" + ORIGINAL_ID);
        if (!existeData && b.carta && b.carta.local && Array.isArray(b.carta.categorias)) {
          await env.CARTA.put("guardado:" + ORIGINAL_ID, JSON.stringify(b.carta));
        }
        const idx = await asegurarOriginal(env, b.carta || null);
        return j(req, { ok: true, guardados: idx });
      }

      // POST /api/guardados (crear nueva copia)
      if (u.pathname === "/api/guardados" && req.method === "POST") {
        let b = {};
        try { b = await req.json(); } catch { return j(req, { error: "JSON no válido" }, 400); }
        const nombre = String(b.nombre || "").trim().slice(0, 80);
        if (!nombre) return j(req, { error: "Escribe un nombre para el guardado." }, 400);

        let cartaObj = b.carta;
        if (!cartaObj) {
          const raw = await env.CARTA.get("carta");
          if (!raw) return j(req, { error: "No hay carta actual para guardar." }, 404);
          cartaObj = JSON.parse(raw);
        }
        if (!cartaObj.local || !Array.isArray(cartaObj.categorias)) {
          return j(req, { error: "Formato de carta no válido." }, 400);
        }
        const serial = JSON.stringify(cartaObj);
        if (serial.length > 350000) return j(req, { error: "Copia demasiado grande." }, 413);

        let idx = await asegurarOriginal(env, null);
        const manuales = idx.filter(x => !x.protegido);
        if (manuales.length >= MAX_GUARDADOS) {
          return j(req, { error: "Has alcanzado el máximo de " + MAX_GUARDADOS + " copias. Borra alguna antigua para guardar una nueva." }, 400);
        }

        const id = "g_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
        const entry = {
          id,
          nombre,
          fecha: fechaMadrid(),
          protegido: false
        };
        await env.CARTA.put("guardado:" + id, serial);
        // Poner los nuevos arriba, manteniendo la Carta original siempre presente
        const originales = idx.filter(x => x.protegido);
        const resto = idx.filter(x => !x.protegido);
        idx = [entry, ...resto, ...originales];
        await env.CARTA.put("guardados:index", JSON.stringify(idx));
        return j(req, { ok: true, guardado: entry, guardados: idx }, 201);
      }

      // POST /api/guardados/:id/restaurar
      const mRest = u.pathname.match(/^\/api\/guardados\/([a-zA-Z0-9_-]+)\/restaurar$/);
      if (mRest && req.method === "POST") {
        const id = mRest[1];
        const raw = await env.CARTA.get("guardado:" + id);
        if (!raw) return j(req, { error: "Guardado no encontrado." }, 404);
        let d;
        try { d = JSON.parse(raw); } catch { return j(req, { error: "Copia dañada." }, 500); }
        d.actualizado = new Date().toISOString();
        await env.CARTA.put("carta", JSON.stringify(d));
        return j(req, { ok: true, carta: d });
      }

      // DELETE /api/guardados/:id
      const mDel = u.pathname.match(/^\/api\/guardados\/([a-zA-Z0-9_-]+)$/);
      if (mDel && req.method === "DELETE") {
        const id = mDel[1];
        let idx = await leerIndice(env);
        const meta = idx.find(x => x.id === id);
        if (id === ORIGINAL_ID || (meta && meta.protegido)) {
          return j(req, { error: "La copia «Carta original» está protegida y no se puede borrar." }, 403);
        }
        if (!meta) return j(req, { error: "Guardado no encontrado." }, 404);
        await env.CARTA.delete("guardado:" + id);
        idx = idx.filter(x => x.id !== id);
        await env.CARTA.put("guardados:index", JSON.stringify(idx));
        return j(req, { ok: true, guardados: idx });
      }
    }

    return j(req, { error: "No encontrado" }, 404);
  }
};
