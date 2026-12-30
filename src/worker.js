/* COPLA · registro de pedidos y panel de gestión
   - POST /api/pedidos      lo llama la tienda cuando el cliente envía o copia el pedido
   - /panel                 panel privado (pide la clave)
   - /api/panel/*           datos del panel (solo con sesión de usuario)
   La base es D1 (binding DB). Las tablas se crean solas la primera vez. */
import PANEL from "./panel.html";

const SEMANA = 60 * 60 * 24 * 30;
let listo = false;

async function preparar(env) {
  if (listo) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS pedidos (
      codigo TEXT PRIMARY KEY, creado TEXT NOT NULL, origen TEXT NOT NULL DEFAULT 'web',
      nombre TEXT, telefono TEXT, entrega TEXT, retiro TEXT, direccion TEXT, nota TEXT,
      items TEXT NOT NULL, total REAL NOT NULL DEFAULT 0, faltan INTEGER NOT NULL DEFAULT 0,
      estado TEXT NOT NULL DEFAULT 'nuevo', fecha_entrega TEXT, entregado TEXT,
      medio TEXT, pagado INTEGER NOT NULL DEFAULT 0, cobrado REAL, descontado INTEGER NOT NULL DEFAULT 0,
      notas_internas TEXT, ip TEXT, actualizado TEXT)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS stock (k TEXT PRIMARY KEY, nombre TEXT, n REAL NOT NULL DEFAULT 0, minimo REAL NOT NULL DEFAULT 0, actualizado TEXT)`),
    env.DB.prepare(`CREATE INDEX IF NOT EXISTS pedidos_creado ON pedidos(creado)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS sesiones (token TEXT PRIMARY KEY, usuario TEXT NOT NULL, vence INTEGER NOT NULL, creado TEXT)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS gastos (id INTEGER PRIMARY KEY AUTOINCREMENT, fecha TEXT NOT NULL, categoria TEXT NOT NULL, detalle TEXT, monto REAL NOT NULL DEFAULT 0, pago TEXT, medio TEXT, reintegrado INTEGER NOT NULL DEFAULT 0, creado TEXT)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS deudas (id TEXT PRIMARY KEY, nombre TEXT NOT NULL, detalle TEXT, orden INTEGER DEFAULT 0)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS deuda_mov (id INTEGER PRIMARY KEY AUTOINCREMENT, deuda TEXT NOT NULL, fecha TEXT NOT NULL, tipo TEXT NOT NULL, categoria TEXT, detalle TEXT, monto REAL NOT NULL DEFAULT 0, pagado INTEGER NOT NULL DEFAULT 0, fpago TEXT)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS cta_cte (id INTEGER PRIMARY KEY AUTOINCREMENT, fecha TEXT NOT NULL, persona TEXT NOT NULL, tipo TEXT NOT NULL, concepto TEXT, detalle TEXT, monto REAL NOT NULL DEFAULT 0, medio TEXT, creado TEXT, items TEXT)`),
  ]);
  // Columna "ref" (código de la tienda) para reconocer pedidos repetidos; si ya existe, no pasa nada.
  try { await env.DB.prepare(`ALTER TABLE pedidos ADD COLUMN ref TEXT`).run(); } catch (e) {}
  try { await env.DB.prepare(`CREATE INDEX IF NOT EXISTS pedidos_ref ON pedidos(ref)`).run(); } catch (e) {}
  listo = true;
}

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });
const ahora = () => new Date().toISOString();
const txt = (v, max = 300) => String(v == null ? "" : v).slice(0, max).trim();
const numero = (v) => { const n = Number(v); return isFinite(n) ? n : 0; };

/* ── sesión del panel: usuario y contraseña ──
   PANEL_USUARIOS (wrangler.jsonc) guarda, por usuario, una sal y la huella PBKDF2 de su contraseña:
   la contraseña nunca queda escrita. Las sesiones viven en la tabla "sesiones" de D1. */
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function huella(clave, sal) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(clave), "PBKDF2", false, ["deriveBits"]);
  const bytes = new Uint8Array(sal.match(/../g).map((h) => parseInt(h, 16)));
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: bytes, iterations: 100000 }, k, 256));
}
function usuarios(env) { try { return JSON.parse(env.PANEL_USUARIOS || "{}"); } catch (e) { return {}; } }
async function claveOk(env, usuario, clave) {
  const u = usuarios(env)[String(usuario || "").trim().toLowerCase()];
  if (!u || !u.s || !u.h) return false;
  const dado = await huella(String(clave || ""), u.s);
  let d = dado.length ^ u.h.length; for (let i = 0; i < dado.length; i++) d |= dado.charCodeAt(i) ^ u.h.charCodeAt(i);
  return d === 0;
}
const tokenDe = (req) => { const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)copla_s=([a-f0-9]{64})/); return m ? m[1] : ""; };
async function sesion(env, req) {
  const t = tokenDe(req);
  if (!t) return null;
  const s = await env.DB.prepare(`SELECT usuario FROM sesiones WHERE token = ?1 AND vence > ?2`).bind(t, Math.floor(Date.now() / 1000)).first();
  return s ? s.usuario : null;
}

/* ── ítems que manda la tienda ── */
function limpiarItems(lista) {
  if (!Array.isArray(lista)) return null;
  const items = lista.slice(0, 40).map((it) => {
    const mezcla = {};
    if (it && it.mezcla && typeof it.mezcla === "object") for (const [g, n] of Object.entries(it.mezcla).slice(0, 15)) { const v = Math.round(numero(n)); if (v > 0 && v <= 24) mezcla[txt(g, 60)] = v; }
    return {
      id: txt(it && it.id, 40), producto: txt(it && it.producto, 80), opcion: txt(it && it.opcion, 60), sabor: txt(it && it.sabor, 200),
      mezcla: Object.keys(mezcla).length ? mezcla : undefined,
      cantidad: Math.max(1, Math.min(99, Math.round(numero(it && it.cantidad)) || 1)),
      precio: numero(it && it.precio) > 0 ? Math.round(numero(it.precio)) : null,
    };
  }).filter((it) => it.id && it.producto);
  return items.length ? items : null;
}

/* Teléfono en formato WhatsApp Argentina: +549 + característica + número (sin 0 ni 15) */
function telAR(t) {
  let d = String(t || "").replace(/\D/g, "");
  if (!d) return "";
  d = d.replace(/^00/, "");
  if (d.startsWith("549")) d = d.slice(3); else if (d.startsWith("54")) d = d.slice(2);
  d = d.replace(/^0/, "");
  if (d.length === 12) for (const i of [3, 2, 4]) if (d.substr(i, 2) === "15") { d = d.slice(0, i) + d.slice(i + 2); break; }
  return "+549" + d;
}

async function recibirPedido(req, env) {
  // Interruptor: mientras PEDIDOS_WEB no sea "si", la tienda no guarda los pedidos
  // (el cliente igual los manda por WhatsApp). Se activa en wrangler.jsonc.
  if (String(env.PEDIDOS_WEB || "").toLowerCase() !== "si") return json({ ok: true, guardado: false });
  let b;
  try { b = await req.json(); } catch (e) { return json({ ok: false, error: "formato" }, 400); }
  // "ref" es el código que arma la tienda (W…): sirve para reconocer el mismo pedido si lo copian y después lo envían.
  const ref = txt(b.codigo, 20).toUpperCase();
  if (!/^W[A-Z0-9]{4,19}$/.test(ref)) return json({ ok: false, error: "codigo" }, 400);
  const items = limpiarItems(b.items);
  if (!items) return json({ ok: false, error: "items" }, 400);
  const ip = req.headers.get("cf-connecting-ip") || "";
  const hace = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const r = await env.DB.prepare(`SELECT COUNT(*) AS c FROM pedidos WHERE ip = ?1 AND creado > ?2`).bind(ip, hace).first();
  if (r && r.c >= 12) return json({ ok: false, error: "muchos" }, 429);
  const total = items.reduce((s, it) => s + (it.precio || 0) * it.cantidad, 0);
  const faltan = items.some((it) => !it.precio) ? 1 : 0;
  const datos = [txt(b.nombre, 80), telAR(txt(b.telefono, 40)), b.entrega === "envio" ? "envio" : "retiro", txt(b.retiro, 80), txt(b.direccion, 200), txt(b.nota, 500), JSON.stringify(items), total, faltan];

  // Mismo pedido que ya entró: se actualiza mientras siga nuevo y se devuelve su número.
  const ya = await env.DB.prepare(`SELECT codigo, estado FROM pedidos WHERE ref = ?1 AND origen = 'web'`).bind(ref).first();
  if (ya) {
    if (ya.estado === "nuevo") {
      await env.DB.prepare(`UPDATE pedidos SET nombre=?2, telefono=?3, entrega=?4, retiro=?5, direccion=?6, nota=?7, items=?8, total=?9, faltan=?10, actualizado=?11 WHERE codigo=?1`)
        .bind(ya.codigo, ...datos, ahora()).run();
    }
    return json({ ok: true, codigo: ya.codigo });
  }
  // Pedido nuevo: número correlativo, el mismo que usa el panel (desde el 100).
  for (let intento = 0; intento < 5; intento++) {
    const ult = await env.DB.prepare(`SELECT MAX(CAST(codigo AS INTEGER)) AS m FROM pedidos WHERE codigo GLOB '[0-9]*'`).first();
    const nro = String(Math.max(99, Number(ult && ult.m) || 0) + 1);
    try {
      await env.DB.prepare(`INSERT INTO pedidos (codigo, creado, origen, nombre, telefono, entrega, retiro, direccion, nota, items, total, faltan, ip, ref, notas_internas, actualizado)
        VALUES (?1, ?2, 'web', ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?2)`)
        .bind(nro, ahora(), ...datos, ip, ref, "Pedido web " + ref).run();
      return json({ ok: true, codigo: nro });
    } catch (e) {
      if (!/UNIQUE|constraint/i.test(String(e && e.message))) throw e; // otro pedido tomó ese número: probar el siguiente
    }
  }
  return json({ ok: false, error: "ocupado" }, 503);
}

/* ── API del panel ── */
const COOKIE = "Path=/; HttpOnly; Secure; SameSite=Strict";

async function panelApi(req, env, ruta) {
  if (ruta === "/api/panel/login" && req.method === "POST") {
    let b = {}; try { b = await req.json(); } catch (e) {}
    const usuario = String(b.usuario || "").trim().toLowerCase();
    if (!(await claveOk(env, usuario, b.clave))) { await new Promise((r) => setTimeout(r, 900)); return json({ ok: false }, 401); }
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    const ya = Math.floor(Date.now() / 1000);
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM sesiones WHERE vence < ?1`).bind(ya),
      env.DB.prepare(`INSERT INTO sesiones (token, usuario, vence, creado) VALUES (?1, ?2, ?3, ?4)`).bind(token, usuario, ya + SEMANA, ahora()),
    ]);
    return json({ ok: true, usuario }, 200, { "set-cookie": `copla_s=${token}; Max-Age=${SEMANA}; ${COOKIE}` });
  }
  if (ruta === "/api/panel/salir") {
    const t = tokenDe(req);
    if (t) await env.DB.prepare(`DELETE FROM sesiones WHERE token = ?1`).bind(t).run();
    return json({ ok: true }, 200, { "set-cookie": `copla_s=; Max-Age=0; ${COOKIE}` });
  }
  const usuario = await sesion(env, req);
  if (!usuario) return json({ ok: false, error: "sesion" }, 401);

  if (ruta === "/api/panel/yo") return json({ ok: true, usuario });

  // El panel trabaja con consultas a la base, una por llamada (igual que el artefacto de Claude).
  if (ruta === "/api/panel/sql" && req.method === "POST") {
    let b; try { b = await req.json(); } catch (e) { return json({ ok: false, error: "formato" }, 400); }
    const q = String(b.sql || "").trim();
    if (!q || /\bsesiones\b/i.test(q)) return json({ ok: false, error: "consulta" }, 400);
    const params = Array.isArray(b.params) ? b.params.map((v) => (v == null ? "" : String(v))) : [];
    try {
      const r = await env.DB.prepare(q).bind(...params).all();
      return json({ ok: true, rows: r.results || [] });
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e).slice(0, 200) }, 400);
    }
  }
  return json({ ok: false, error: "ruta" }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const ruta = url.pathname.replace(/\/+$/, "") || "/";
    if (ruta === "/panel") {
      return new Response(PANEL, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "x-frame-options": "DENY" } });
    }
    if (ruta.startsWith("/api/")) {
      if (!env.DB) return json({ ok: false, error: "sin base" }, 503);
      await preparar(env);
      try {
        if (ruta === "/api/pedidos" && req.method === "POST") return await recibirPedido(req, env);
        if (ruta.startsWith("/api/panel/")) {
          if (req.method === "POST") {
            const o = req.headers.get("origin");
            if (o && o !== url.origin) return json({ ok: false }, 403);
          }
          return await panelApi(req, env, ruta);
        }
      } catch (e) {
        return json({ ok: false, error: "interno" }, 500);
      }
      return json({ ok: false, error: "ruta" }, 404);
    }
    return env.ASSETS.fetch(req);
  },
};
