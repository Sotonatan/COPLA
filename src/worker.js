/* COPLA · registro de pedidos y panel de gestión
   - POST /api/pedidos      lo llama la tienda cuando el cliente envía o copia el pedido
   - /panel                 panel privado (pide la clave)
   - /api/panel/*           datos del panel (solo con sesión)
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
  ]);
  listo = true;
}

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });
const ahora = () => new Date().toISOString();
const txt = (v, max = 300) => String(v == null ? "" : v).slice(0, max).trim();
const numero = (v) => { const n = Number(v); return isFinite(n) ? n : 0; };

/* ── sesión del panel ── */
async function sha256(t) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function hmac(clave, t) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(clave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(t));
  return [...new Uint8Array(s)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const hashClave = (env) => (env.PANEL_CLAVE ? sha256(env.PANEL_CLAVE) : Promise.resolve(String(env.PANEL_HASH || "")));
async function claveOk(env, clave) {
  const esperado = await hashClave(env);
  if (!esperado) return false;
  const dado = await sha256(String(clave || ""));
  if (dado.length !== esperado.length) return false;
  let d = 0; for (let i = 0; i < dado.length; i++) d |= dado.charCodeAt(i) ^ esperado.charCodeAt(i);
  return d === 0;
}
async function crearSesion(env) {
  const vence = Math.floor(Date.now() / 1000) + SEMANA;
  return vence + "." + (await hmac(await hashClave(env), "panel." + vence));
}
async function sesionOk(env, req) {
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)copla_panel=([^;]+)/);
  if (!m) return false;
  const [vence, firma] = m[1].split(".");
  if (!vence || !firma || +vence < Date.now() / 1000) return false;
  return firma === (await hmac(await hashClave(env), "panel." + vence));
}

/* ── stock: qué unidades mueve cada ítem ── */
// Productos que se arman por gusto (empanadas, hamburguesitas): el stock va por gusto, en unidades.
// El resto: por producto, presentación y sabor, en unidades vendidas.
function movimientos(items) {
  const out = [];
  for (const it of items || []) {
    const cant = numero(it.cantidad) || 0;
    if (it.mezcla && typeof it.mezcla === "object" && Object.keys(it.mezcla).length) {
      for (const [gusto, n] of Object.entries(it.mezcla)) out.push({ k: `${it.id}|${gusto}`, nombre: `${it.producto} · ${gusto}`, n: numero(n) * cant });
    } else {
      out.push({ k: `${it.id}|${it.opcion || ""}|${it.sabor || ""}`, nombre: [it.producto, it.opcion, it.sabor].filter(Boolean).join(" · "), n: cant });
    }
  }
  return out;
}
async function moverStock(env, items, signo) {
  const ms = movimientos(items);
  if (!ms.length) return;
  await env.DB.batch(ms.map((m) => env.DB.prepare(
    `INSERT INTO stock (k, nombre, n, actualizado) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT(k) DO UPDATE SET n = n + ?3, actualizado = ?4`).bind(m.k, m.nombre, signo * m.n, ahora())));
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

async function recibirPedido(req, env) {
  // Interruptor: mientras PEDIDOS_WEB no sea "si", la tienda no guarda los pedidos
  // (el cliente igual los manda por WhatsApp con su número). Se activa en wrangler.jsonc.
  if (String(env.PEDIDOS_WEB || "").toLowerCase() !== "si") return json({ ok: true, guardado: false });
  let b;
  try { b = await req.json(); } catch (e) { return json({ ok: false, error: "formato" }, 400); }
  const codigo = txt(b.codigo, 20).toUpperCase();
  if (!/^[A-Z0-9-]{4,20}$/.test(codigo)) return json({ ok: false, error: "codigo" }, 400);
  const items = limpiarItems(b.items);
  if (!items) return json({ ok: false, error: "items" }, 400);
  const ip = req.headers.get("cf-connecting-ip") || "";
  const hace = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const r = await env.DB.prepare(`SELECT COUNT(*) AS c FROM pedidos WHERE ip = ?1 AND creado > ?2`).bind(ip, hace).first();
  if (r && r.c >= 12) return json({ ok: false, error: "muchos" }, 429);
  const total = items.reduce((s, it) => s + (it.precio || 0) * it.cantidad, 0);
  const faltan = items.some((it) => !it.precio) ? 1 : 0;
  // Si el cliente toca "Copiar" y después "Enviar", es el mismo pedido: se actualiza mientras siga nuevo.
  await env.DB.prepare(`INSERT INTO pedidos (codigo, creado, origen, nombre, telefono, entrega, retiro, direccion, nota, items, total, faltan, ip, actualizado)
    VALUES (?1, ?2, 'web', ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?2)
    ON CONFLICT(codigo) DO UPDATE SET nombre=?3, telefono=?4, entrega=?5, retiro=?6, direccion=?7, nota=?8, items=?9, total=?10, faltan=?11, actualizado=?2
    WHERE pedidos.estado = 'nuevo' AND pedidos.origen = 'web'`)
    .bind(codigo, ahora(), txt(b.nombre, 80), txt(b.telefono, 40), b.entrega === "envio" ? "envio" : "retiro", txt(b.retiro, 80), txt(b.direccion, 200), txt(b.nota, 500),
      JSON.stringify(items), total, faltan, ip).run();
  return json({ ok: true, codigo });
}

/* ── API del panel ── */
const ESTADOS = ["nuevo", "confirmado", "preparado", "entregado", "cancelado"];
const MEDIOS = ["", "Efectivo", "Transferencia", "Mercado Pago", "Otro"];

async function panelApi(req, env, ruta) {
  if (ruta === "/api/panel/login" && req.method === "POST") {
    let b = {}; try { b = await req.json(); } catch (e) {}
    if (!(await claveOk(env, b.clave))) { await new Promise((r) => setTimeout(r, 700)); return json({ ok: false }, 401); }
    return json({ ok: true }, 200, { "set-cookie": `copla_panel=${await crearSesion(env)}; Path=/; Max-Age=${SEMANA}; HttpOnly; Secure; SameSite=Strict` });
  }
  if (ruta === "/api/panel/salir") return json({ ok: true }, 200, { "set-cookie": "copla_panel=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict" });
  if (!(await sesionOk(env, req))) return json({ ok: false, error: "sesion" }, 401);

  if (ruta === "/api/panel/datos" && req.method === "GET") {
    const u = new URL(req.url);
    const desde = txt(u.searchParams.get("desde"), 10) || new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10);
    const ped = await env.DB.prepare(`SELECT codigo, creado, origen, nombre, telefono, entrega, retiro, direccion, nota, items, total, faltan, estado, fecha_entrega, entregado, medio, pagado, cobrado, descontado, notas_internas
      FROM pedidos WHERE creado >= ?1 OR estado IN ('nuevo','confirmado','preparado') OR (estado='entregado' AND pagado=0) ORDER BY creado DESC LIMIT 2000`).bind(desde).all();
    const st = await env.DB.prepare(`SELECT k, nombre, n, minimo FROM stock ORDER BY nombre`).all();
    return json({ ok: true, pedidos: ped.results.map((p) => ({ ...p, items: JSON.parse(p.items || "[]") })), stock: st.results });
  }

  if (ruta === "/api/panel/pedido" && req.method === "POST") {
    let b; try { b = await req.json(); } catch (e) { return json({ ok: false }, 400); }
    const codigo = txt(b.codigo, 20).toUpperCase();
    let p = codigo ? await env.DB.prepare(`SELECT * FROM pedidos WHERE codigo = ?1`).bind(codigo).first() : null;
    if (!p) {
      // pedido cargado a mano (llegó por WhatsApp, teléfono o en persona)
      const items = limpiarItems(b.items);
      if (!items) return json({ ok: false, error: "items" }, 400);
      const ult = await env.DB.prepare(`SELECT MAX(CAST(codigo AS INTEGER)) AS m FROM pedidos WHERE codigo GLOB '[0-9]*'`).first();
      const nuevo = String(Math.max(99, Number(ult && ult.m) || 0) + 1); // numeración correlativa desde el 100
      const total = b.total != null ? numero(b.total) : items.reduce((s, it) => s + (it.precio || 0) * it.cantidad, 0);
      await env.DB.prepare(`INSERT INTO pedidos (codigo, creado, origen, nombre, telefono, entrega, retiro, direccion, nota, items, total, faltan, estado, fecha_entrega, medio, pagado, actualizado)
        VALUES (?1, ?2, 'manual', ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 0, 'confirmado', ?11, ?12, ?13, ?2)`)
        .bind(nuevo, b.creado ? txt(b.creado, 30) : ahora(), txt(b.nombre, 80), txt(b.telefono, 40), b.entrega === "envio" ? "envio" : "retiro", txt(b.retiro, 80), txt(b.direccion, 200), txt(b.nota, 500),
          JSON.stringify(items), total, txt(b.fecha_entrega, 10) || null, MEDIOS.includes(b.medio) ? b.medio : "", b.pagado ? 1 : 0).run();
      return json({ ok: true, codigo: nuevo });
    }
    const set = {};
    if (b.estado != null && ESTADOS.includes(b.estado)) set.estado = b.estado;
    if (b.medio != null && MEDIOS.includes(b.medio)) set.medio = b.medio;
    if (b.pagado != null) set.pagado = b.pagado ? 1 : 0;
    if (b.total != null && isFinite(Number(b.total))) set.total = numero(b.total);
    if (b.cobrado !== undefined) set.cobrado = b.cobrado === null || b.cobrado === "" ? null : numero(b.cobrado);
    if (b.fecha_entrega !== undefined) set.fecha_entrega = txt(b.fecha_entrega, 10) || null;
    if (b.notas_internas !== undefined) set.notas_internas = txt(b.notas_internas, 800);
    if (b.telefono !== undefined) set.telefono = txt(b.telefono, 40);
    if (b.nombre !== undefined) set.nombre = txt(b.nombre, 80);
    if (b.items !== undefined) { const it = limpiarItems(b.items); if (it) set.items = JSON.stringify(it); }
    const items = JSON.parse(set.items || p.items || "[]");
    // Stock: se descuenta al entregar; si se vuelve atrás o se cancela, se devuelve.
    const quedaEntregado = (set.estado || p.estado) === "entregado";
    if (quedaEntregado && !p.descontado) { await moverStock(env, items, -1); set.descontado = 1; set.entregado = ahora(); }
    else if (!quedaEntregado && p.descontado) { await moverStock(env, JSON.parse(p.items || "[]"), +1); set.descontado = 0; set.entregado = null; }
    else if (quedaEntregado && p.descontado && set.items) { await moverStock(env, JSON.parse(p.items || "[]"), +1); await moverStock(env, items, -1); }
    const campos = Object.keys(set);
    if (campos.length) {
      await env.DB.prepare(`UPDATE pedidos SET ${campos.map((c, i) => `${c} = ?${i + 2}`).join(", ")}, actualizado = ?${campos.length + 2} WHERE codigo = ?1`)
        .bind(codigo, ...campos.map((c) => set[c]), ahora()).run();
    }
    return json({ ok: true });
  }

  if (ruta === "/api/panel/borrar" && req.method === "POST") {
    let b; try { b = await req.json(); } catch (e) { return json({ ok: false }, 400); }
    const p = await env.DB.prepare(`SELECT * FROM pedidos WHERE codigo = ?1`).bind(txt(b.codigo, 20)).first();
    if (!p) return json({ ok: true });
    if (p.descontado) await moverStock(env, JSON.parse(p.items || "[]"), +1);
    await env.DB.prepare(`DELETE FROM pedidos WHERE codigo = ?1`).bind(p.codigo).run();
    return json({ ok: true });
  }

  if (ruta === "/api/panel/stock" && req.method === "POST") {
    let b; try { b = await req.json(); } catch (e) { return json({ ok: false }, 400); }
    const k = txt(b.k, 200);
    if (!k) return json({ ok: false }, 400);
    if (b.borrar) { await env.DB.prepare(`DELETE FROM stock WHERE k = ?1`).bind(k).run(); return json({ ok: true }); }
    const n = numero(b.n), minimo = numero(b.minimo);
    const modo = b.sumar ? "n = n + ?3" : "n = ?3";
    await env.DB.prepare(`INSERT INTO stock (k, nombre, n, minimo, actualizado) VALUES (?1, ?2, ?3, ?4, ?5)
      ON CONFLICT(k) DO UPDATE SET ${modo}, nombre = COALESCE(NULLIF(?2,''), nombre), minimo = CASE WHEN ?6 THEN ?4 ELSE minimo END, actualizado = ?5`)
      .bind(k, txt(b.nombre, 200), n, minimo, ahora(), b.minimo != null ? 1 : 0).run();
    return json({ ok: true });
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
