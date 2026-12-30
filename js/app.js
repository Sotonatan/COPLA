/* COPLA · tienda y carrito
   Los datos se editan en js/config.js y js/productos.js. */
(function () {
  "use strict";

  const CONFIG = window.COPLA_CONFIG || {};
  const PRODUCTOS = window.COPLA_PRODUCTOS || [];
  const CLAVE_CARRITO = "copla-carrito-v2";

  const $ = (sel, raiz = document) => raiz.querySelector(sel);
  const $$ = (sel, raiz = document) => Array.from(raiz.querySelectorAll(sel));

  const formatoNumero = new Intl.NumberFormat(CONFIG.locale || "es-AR", { maximumFractionDigits: 2 });
  const tienePrecio = (p) => typeof p === "number" && isFinite(p) && p > 0;
  const precioTexto = (p) => tienePrecio(p) ? `${CONFIG.moneda || "$"} ${formatoNumero.format(p)}` : (CONFIG.textoSinPrecio || "A confirmar");

  const escapar = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- Carrito: estado ---------- */
  let carrito = cargarCarrito();

  function cargarCarrito() {
    try {
      const datos = JSON.parse(localStorage.getItem(CLAVE_CARRITO) || "[]");
      return Array.isArray(datos) ? datos.filter(buscarItem) : [];
    } catch (e) {
      return [];
    }
  }

  function guardarCarrito() {
    try { localStorage.setItem(CLAVE_CARRITO, JSON.stringify(carrito)); } catch (e) { /* sin almacenamiento */ }
  }

  // Devuelve producto y opción actuales (el precio siempre sale del catálogo).
  function buscarItem(item) {
    const producto = PRODUCTOS.find((p) => p.id === item.id);
    if (!producto) return null;
    const opcion = producto.opciones[item.opcion];
    if (!opcion) return null;
    return { producto, opcion, precio: precioDe(producto, opcion, item.mezcla || leerMezcla(item.sabor)) };
  }

  // Precio de UNA unidad del ítem (una pizza, una bandeja, una bolsa).
  // Empanadas: cada una vale su docena ÷ 12, así se pueden mezclar gustos;
  // la media docena suma el recargo. Se redondea a $10.
  function precioDe(producto, opcion, mezcla) {
    if (!producto.preciosDocena) return tienePrecio(opcion.precio) ? opcion.precio : null;
    let suma = 0, unidades = 0;
    for (const [gusto, n] of Object.entries(mezcla || {})) {
      const docena = producto.preciosDocena[gusto];
      if (!tienePrecio(docena)) return null;
      suma += (n * docena) / 12;
      unidades += n;
    }
    if (!unidades) return null;
    if (opcion.armar === 6) suma += producto.recargoMedia || 0;
    return Math.round(suma / 10) * 10;
  }

  // Precio mínimo de una presentación de empanadas (todas del gusto más barato).
  function precioDesde(producto, opcion) {
    const minimo = Math.min(...Object.values(producto.preciosDocena).filter(tienePrecio));
    return Math.round(((opcion.armar * minimo) / 12 + (opcion.armar === 6 ? producto.recargoMedia || 0 : 0)) / 10) * 10;
  }

  // "2 Pollo, 4 Soja" → { Pollo: 2, Soja: 4 }
  function leerMezcla(texto) {
    const mezcla = {};
    String(texto || "").split(",").forEach((parte) => {
      const m = parte.trim().match(/^(\d+)\s+(.+)$/);
      if (m) mezcla[m[2]] = (mezcla[m[2]] || 0) + parseInt(m[1], 10);
    });
    return mezcla;
  }

  function agregar(id, opcion, sabor, cantidad, mezcla) {
    const existente = carrito.find((i) => i.id === id && i.opcion === opcion && (i.sabor || "") === (sabor || ""));
    if (existente) existente.cantidad += cantidad;
    else carrito.push({ id, opcion, sabor: sabor || "", cantidad, ...(mezcla ? { mezcla } : {}) });
    guardarCarrito();
    pintarCarrito();
  }

  function calcularTotales() {
    let total = 0, unidades = 0, faltanPrecios = false;
    carrito.forEach((item) => {
      const info = buscarItem(item);
      if (!info) return;
      unidades += item.cantidad;
      if (tienePrecio(info.precio)) total += info.precio * item.cantidad;
      else faltanPrecios = true;
    });
    return { total, unidades, faltanPrecios };
  }

  /* ---------- Tienda ---------- */
  function pintarTienda() {
    const grilla = $("#grilla-productos");
    grilla.innerHTML = PRODUCTOS.map((p) => {
      const imagen = p.foto
        ? `<img class="tarjeta-foto" src="${escapar(p.foto)}" alt="${escapar(p.nombre)}" loading="lazy">`
        : `<img class="tarjeta-copo" src="${escapar(p.copo || "img/copo/copo-saludo.png")}" alt="Copo con ${escapar(p.nombre.toLowerCase())}" loading="lazy">`;
      const opciones = p.opciones.length > 1
        ? `<div class="opciones" role="radiogroup" aria-label="Presentación">${p.opciones.map((o, i) =>
            `<button type="button" class="opcion${i === 0 ? " activa" : ""}" role="radio" aria-checked="${i === 0}" data-opcion="${i}">${escapar(o.nombre)}</button>`).join("")}</div>`
        : `<p class="opcion-unica">${escapar(p.opciones[0].nombre)}</p>`;
      const meta = metaArmar(p, 0);
      const sabores = !(p.sabores && p.sabores.length) ? ""
        : meta
          ? `<div class="armar" data-armar="${meta}">
              <p class="armar-titulo"><span data-armar-titulo>Repartí por gusto</span> <span class="armar-cuenta" data-armar-cuenta>0 de ${meta}</span></p>
              ${(p.lineas || [{ nombre: "", sabores: p.sabores }]).map((l, li) => {
                const filas = l.sabores.map((s) => { const i = p.sabores.indexOf(s); return `
                <div class="armar-fila${gustoBloqueado(p, s) ? " bloqueado" : ""}">
                  <span>${escapar(s)}${gustoBloqueado(p, s) ? ` <small>${saborPronto(p, s) ? "Próximamente" : "Precio a confirmar"}</small>` : ""}</span>
                  <div class="cantidad cantidad-chica">
                    <button type="button" data-armar-menos="${i}" aria-label="Una menos de ${escapar(s)}">−</button>
                    <output data-armar-cant="${i}">0</output>
                    <button type="button" data-armar-mas="${i}" aria-label="Una más de ${escapar(s)}">+</button>
                  </div>
                </div>`; }).join("");
                return l.nombre ? `<details class="armar-linea" data-linea="${li}">
                  <summary><span>${escapar(l.nombre)}</span><span class="armar-linea-cuenta" data-linea-cuenta></span></summary>${filas}</details>` : filas;
              }).join("")}
            </div>`
          : `<label class="sabor">Sabor <select data-sabor>${(p.opciones[0].sabores || p.sabores).map((s) => `<option value="${escapar(s)}">${escapar(s)}${saborPronto(p, s) ? " (próximamente)" : ""}</option>`).join("")}</select></label>`;
      const tablaPrecios = p.preciosDocena ? `
          <div class="precios-gusto">
            <table>
              <thead><tr><th scope="col">Gusto</th><th scope="col">Media docena</th><th scope="col">Docena</th></tr></thead>
              <tbody>${(p.lineas || [{ nombre: "", sabores: p.sabores }]).map((l) => (l.nombre ? `<tr class="grupo"><th colspan="3" scope="colgroup">${escapar(l.nombre)}</th></tr>` : "") + l.sabores.map((g) => [g, p.preciosDocena[g]]).map(([g, d]) => gustoBloqueado(p, g)
                ? `<tr><th scope="row">${escapar(g)}</th><td colspan="2" class="a-confirmar">${saborPronto(p, g) ? "Próximamente" : "Precio a confirmar"}</td></tr>`
                : `<tr><th scope="row">${escapar(g)}</th><td>${precioTexto(d / 2 + (p.recargoMedia || 0))}</td><td class="mejor">${precioTexto(d)}</td></tr>`).join("")).join("")}
              </tbody>
            </table>
            <p class="conviene">Armá tu pedido con el sabor que más te guste${p.lineas ? " · podés mezclar las dos líneas" : ""}</p>
          </div>` : "";
      return `
        <article class="tarjeta color-${escapar(p.color || "naranja")}" data-producto="${escapar(p.id)}">
          ${p.etiqueta ? `<span class="tarjeta-etiqueta" data-sello="${escapar(p.etiqueta.toLowerCase())}">${escapar(p.etiqueta)}</span>` : ""}
          <h3>${escapar(p.nombre)}</h3>
          <div class="tarjeta-imagen${p.foto ? " con-foto" : ""}">${imagen}</div>
          <p class="tarjeta-desc">${escapar(p.descripcion || "")}</p>
          ${p.conservacion ? `<details class="tarjeta-conservacion"><summary>Cómo conservarlos</summary><p>${escapar(p.conservacion)}</p></details>` : ""}
          ${tablaPrecios}
          ${opciones}
          ${sabores}
          <div class="tarjeta-acciones">
            <div class="cantidad" aria-label="Cantidad">
              <button type="button" data-menos aria-label="Restar uno">−</button>
              <output data-cantidad>1</output>
              <button type="button" data-mas aria-label="Sumar uno">+</button>
            </div>
            <button type="button" class="boton boton-azul boton-agregar" data-agregar>
              Agregar · <span data-precio></span>
            </button>
          </div>
        </article>`;
    }).join("");

    $$(".tarjeta", grilla).forEach(actualizarTarjeta);

    grilla.addEventListener("click", (e) => {
      const tarjeta = e.target.closest(".tarjeta");
      if (!tarjeta) return;
      const salida = $("[data-cantidad]", tarjeta);
      let cant = parseInt(salida.textContent, 10) || 1;

      const botonOpcion = e.target.closest("[data-opcion]");
      const armarMas = e.target.closest("[data-armar-mas]");
      const armarMenos = e.target.closest("[data-armar-menos]");
      if (armarMas || armarMenos) {
        const i = (armarMas || armarMenos).dataset[armarMas ? "armarMas" : "armarMenos"];
        const celda = $(`[data-armar-cant="${i}"]`, tarjeta);
        const n = parseInt(celda.textContent, 10) || 0;
        const { total, meta } = armado(tarjeta);
        if (armarMas && total < meta) celda.textContent = n + 1;
        if (armarMenos && n > 0) celda.textContent = n - 1;
      } else if (botonOpcion) {
        $$(".opcion", tarjeta).forEach((b) => { b.classList.remove("activa"); b.setAttribute("aria-checked", "false"); });
        botonOpcion.classList.add("activa");
        botonOpcion.setAttribute("aria-checked", "true");
        const productoSel = PRODUCTOS.find((p) => p.id === tarjeta.dataset.producto);
        const saboresOpcion = productoSel.opciones[opcionElegida(tarjeta)].sabores;
        const select = $("[data-sabor]", tarjeta);
        if (select && saboresOpcion) {
          const previo = select.value;
          select.innerHTML = saboresOpcion.map((s) => `<option value="${escapar(s)}">${escapar(s)}</option>`).join("");
          if (saboresOpcion.includes(previo)) select.value = previo;
        }
        const caja = $("[data-armar]", tarjeta);
        if (caja) {
          const producto = PRODUCTOS.find((p) => p.id === tarjeta.dataset.producto);
          const meta = metaArmar(producto, opcionElegida(tarjeta));
          caja.dataset.armar = meta;
          
          if (armado(tarjeta).total > meta) $$("[data-armar-cant]", caja).forEach((o) => (o.textContent = "0"));
        }
      } else if (e.target.closest("[data-mas]")) {
        cant = Math.min(cant + 1, 99);
      } else if (e.target.closest("[data-menos]")) {
        cant = Math.max(cant - 1, 1);
      } else if (e.target.closest("[data-agregar]")) {
        const producto = PRODUCTOS.find((p) => p.id === tarjeta.dataset.producto);
        const opcion = opcionElegida(tarjeta);
        const mezcla = armado(tarjeta);
        if (mezcla.meta && mezcla.total !== mezcla.meta) {
          avisar(`Te faltan ${mezcla.meta - mezcla.total} para completar`);
          return;
        }
        const sabor = mezcla.meta ? mezcla.texto : ($("[data-sabor]", tarjeta)?.value || "");
        if (!mezcla.meta && saborPronto(producto, sabor)) {
          avisar(`${sabor} llega pronto: elegí otro sabor`);
          return;
        }
        agregar(producto.id, opcion, sabor, cant, mezcla.meta ? mezcla.cuenta : null);
        $$("[data-armar-cant]", tarjeta).forEach((o) => (o.textContent = "0"));
        cant = 1;
        avisar(`Sumaste ${producto.nombre} al carrito`);
        const boton = e.target.closest("[data-agregar]");
        boton.classList.add("agregado");
        setTimeout(() => boton.classList.remove("agregado"), 600);
      }
      salida.textContent = cant;
      actualizarTarjeta(tarjeta);
    });
  }

  document.addEventListener("change", (e) => {
    const select = e.target.closest("[data-sabor]");
    if (select) actualizarTarjeta(select.closest("[data-producto]"));
  });

  function pintarProximamente() {
    const lista = window.COPLA_PROXIMAMENTE || [];
    const seccion = $("[data-proximamente-seccion]");
    if (!lista.length) { seccion.hidden = true; return; }
    $("[data-proximamente]").innerHTML = lista.map((p) => `
      <article class="tarjeta tarjeta-pronto color-${escapar(p.color || "azul")}">
        <span class="tarjeta-etiqueta" data-sello="pronto">Pronto</span>
        <h3>${escapar(p.nombre)}</h3>
        <div class="tarjeta-imagen con-foto">${p.foto ? `<img class="tarjeta-foto" src="${escapar(p.foto)}" alt="${escapar(p.nombre)}" loading="lazy">` : ""}</div>
        <p class="tarjeta-desc">${escapar(p.descripcion || "")}</p>
      </article>`).join("");
  }

  // Cuántas unidades se arman: la de la presentación elegida o la del producto.
  function metaArmar(producto, i) {
    const opcion = producto.opciones[i] || {};
    return opcion.armar || producto.armar || 0;
  }

  // Cuántas eligió de cada gusto en los productos para armar (ej. media docena).
  function armado(tarjeta) {
    const caja = $("[data-armar]", tarjeta);
    if (!caja) return { meta: 0, total: 0, texto: "", cuenta: {} };
    const producto = PRODUCTOS.find((p) => p.id === tarjeta.dataset.producto);
    const partes = [];
    const cuenta = {};
    let total = 0;
    $$("[data-armar-cant]", caja).forEach((o) => {
      const n = parseInt(o.textContent, 10) || 0;
      total += n;
      if (n) {
        const gusto = producto.sabores[o.dataset.armarCant];
        partes.push(`${n} ${gusto}`);
        cuenta[gusto] = n;
      }
    });
    return { meta: parseInt(caja.dataset.armar, 10), total, texto: partes.join(", "), cuenta };
  }

  function opcionElegida(tarjeta) {
    const activa = $(".opcion.activa", tarjeta);
    return activa ? parseInt(activa.dataset.opcion, 10) : 0;
  }

  // Sabores que se muestran pero todavía no se venden (ver "saboresPronto" en productos.js).
  function saborPronto(producto, sabor) {
    return (producto.saboresPronto || []).includes(sabor);
  }

  // Gusto de empanada que se muestra pero no se puede elegir (próximamente o sin precio).
  function gustoBloqueado(producto, sabor) {
    return saborPronto(producto, sabor) || (producto.preciosDocena && !tienePrecio(producto.preciosDocena[sabor]));
  }

  function actualizarTarjeta(tarjeta) {
    const producto = PRODUCTOS.find((p) => p.id === tarjeta.dataset.producto);
    const opcion = producto.opciones[opcionElegida(tarjeta)];
    const cant = parseInt($("[data-cantidad]", tarjeta).textContent, 10) || 1;
    const pronto = saborPronto(producto, $("[data-sabor]", tarjeta)?.value || "");
    let textoPrecio;
    if (pronto) textoPrecio = "Próximamente";
    else if (producto.preciosDocena) {
      const elegido = armado(tarjeta);
      const precio = precioDe(producto, opcion, elegido.cuenta);
      textoPrecio = precio != null && elegido.total === elegido.meta ? precioTexto(precio * cant)
        : `desde ${precioTexto(precioDesde(producto, opcion) * cant)}`;
    } else textoPrecio = tienePrecio(opcion.precio) ? precioTexto(opcion.precio * cant) : precioTexto(null);
    $("[data-precio]", tarjeta).textContent = textoPrecio;
    $("[data-agregar]", tarjeta).classList.toggle("pronto", pronto);
    $("[data-agregar]", tarjeta).setAttribute("aria-disabled", pronto ? "true" : "false");
    const { meta, total } = armado(tarjeta);
    if (meta) {
      const cuenta = $("[data-armar-cuenta]", tarjeta);
      cuenta.textContent = `${total} de ${meta}`;
      cuenta.classList.toggle("completa", total === meta);
      $$("[data-armar-mas]", tarjeta).forEach((b) => (b.disabled = total >= meta || gustoBloqueado(producto, producto.sabores[b.dataset.armarMas])));
      $$("[data-armar-menos]", tarjeta).forEach((b) => (b.disabled = $(`[data-armar-cant="${b.dataset.armarMenos}"]`, tarjeta).textContent === "0"));
      $("[data-agregar]", tarjeta).classList.toggle("incompleto", total !== meta);
      $$("[data-linea]", tarjeta).forEach((d) => {
        const n = $$("[data-armar-cant]", d).reduce((t, o) => t + (parseInt(o.textContent, 10) || 0), 0);
        $("[data-linea-cuenta]", d).textContent = n ? `${n} elegidas` : "";
      });
    }
  }

  /* ---------- Carrito: vista ---------- */
  function pintarCarrito() {
    const lista = $("[data-carrito-lista]");
    const { total, unidades, faltanPrecios } = calcularTotales();

    lista.innerHTML = carrito.map((item, indice) => {
      const info = buscarItem(item);
      if (!info) return "";
      const { producto, opcion } = info;
      const subtotal = tienePrecio(info.precio) ? precioTexto(info.precio * item.cantidad) : precioTexto(null);
      const miniatura = producto.foto || producto.copo || "img/copo/copo-saludo.png";
      return `
        <li class="item color-${escapar(producto.color || "naranja")}">
          <div class="item-mini${producto.foto ? " con-foto" : ""}"><img src="${escapar(miniatura)}" alt=""></div>
          <div class="item-info">
            <p class="item-nombre">${escapar(producto.nombre)}</p>
            <p class="item-detalle">${escapar(opcion.nombre)}${item.sabor ? ` · ${escapar(item.sabor)}` : ""}</p>
            <div class="cantidad cantidad-chica">
              <button type="button" data-item-menos="${indice}" aria-label="Restar uno">−</button>
              <output>${item.cantidad}</output>
              <button type="button" data-item-mas="${indice}" aria-label="Sumar uno">+</button>
            </div>
          </div>
          <div class="item-lado">
            <p class="item-subtotal">${subtotal}</p>
            <button type="button" class="item-quitar" data-item-quitar="${indice}">Quitar</button>
          </div>
        </li>`;
    }).join("");

    const vacio = carrito.length === 0;
    $("[data-carrito-vacio]").hidden = !vacio;
    $("[data-carrito-pie]").hidden = vacio;
    lista.hidden = vacio;

    const textoTotal = faltanPrecios && total === 0 ? precioTexto(null) : precioTexto(total) + (faltanPrecios ? " + a confirmar" : "");
    $("[data-total]").textContent = textoTotal;
    $("[data-aviso-precio]").hidden = !faltanPrecios;

    $$("[data-contador]").forEach((c) => { c.textContent = unidades; c.hidden = unidades === 0; });
    const flotante = $(".carrito-flotante");
    flotante.hidden = unidades === 0;
    $("[data-total-flotante]").textContent = `${unidades} ${unidades === 1 ? "producto" : "productos"}`;
  }

  function enlazarCarrito() {
    const panel = $("#carrito");
    const fondo = $(".carrito-fondo");

    const abrir = () => {
      panel.classList.add("abierto");
      panel.setAttribute("aria-hidden", "false");
      fondo.hidden = false;
      document.body.classList.add("sin-scroll");
      setTimeout(() => $(".carrito-cerrar").focus(), 50);
    };
    const cerrar = () => {
      panel.classList.remove("abierto");
      panel.setAttribute("aria-hidden", "true");
      fondo.hidden = true;
      document.body.classList.remove("sin-scroll");
    };

    $$("[data-abrir-carrito]").forEach((b) => b.addEventListener("click", abrir));
    $$("[data-cerrar-carrito]").forEach((b) => b.addEventListener("click", cerrar));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrar(); });
    $("[data-ir-tienda]").addEventListener("click", () => { cerrar(); $("#tienda").scrollIntoView({ behavior: "smooth" }); });
    if (location.hash === "#carrito") abrir();

    panel.addEventListener("click", (e) => {
      const t = e.target;
      if (t.dataset.itemMas !== undefined) { const i = carrito[+t.dataset.itemMas]; i.cantidad = Math.min(i.cantidad + 1, 99); }
      else if (t.dataset.itemMenos !== undefined) { const i = carrito[+t.dataset.itemMenos]; if (i.cantidad > 1) i.cantidad--; else carrito.splice(+t.dataset.itemMenos, 1); }
      else if (t.dataset.itemQuitar !== undefined) { carrito.splice(+t.dataset.itemQuitar, 1); }
      else return;
      guardarCarrito();
      pintarCarrito();
    });

    $("[data-vaciar]").addEventListener("click", () => {
      carrito = [];
      olvidarCodigo();
      guardarCarrito();
      pintarCarrito();
    });

    $("[data-copiar]").addEventListener("click", async () => {
      if (!carrito.length) return;
      const texto = armarMensaje(await registrarPedido(codigoPedido()));
      let copiado = false;
      try {
        await navigator.clipboard.writeText(texto);
        copiado = true;
      } catch (e) {
        const area = document.createElement("textarea");
        area.value = texto;
        document.body.appendChild(area);
        area.select();
        try { copiado = document.execCommand("copy"); } catch (err) { /* sin portapapeles */ }
        document.body.removeChild(area);
      }
      avisar(copiado ? "Pedido copiado. ¡Pegalo en tu mensaje!" : "No pudimos copiar el pedido en este navegador.");
    });

    $("[data-enviar]").addEventListener("click", async () => {
      if (!carrito.length) return;
      // La ventana se abre en el momento del toque (si no, el navegador la bloquea) y se completa cuando llega el número.
      let ventana = null;
      try { ventana = window.open("", "_blank"); } catch (e) { /* sin ventanas */ }
      const link = linkWhatsApp(armarMensaje(await registrarPedido(codigoPedido())));
      if (ventana && !ventana.closed) { try { ventana.opener = null; } catch (e) {} ventana.location.href = link; }
      else location.href = link;
    });
  }

  /* ---------- Registro del pedido (panel de COPLA) ---------- */
  // Cada pedido lleva un código que va en el mensaje de WhatsApp y en el panel.
  // Si la persona copia y después envía (o corrige y reenvía), se usa el mismo código.
  const CLAVE_CODIGO = "copla-pedido-codigo";
  function codigoPedido() {
    try {
      const g = JSON.parse(localStorage.getItem(CLAVE_CODIGO) || "null");
      if (g && g.codigo && Date.now() - g.t < 3 * 60 * 60 * 1000) return g.codigo;
    } catch (e) { /* sin almacenamiento */ }
    const letras = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let c = "W";
    for (let i = 0; i < 5; i++) c += letras[Math.floor(Math.random() * letras.length)];
    try { localStorage.setItem(CLAVE_CODIGO, JSON.stringify({ codigo: c, t: Date.now() })); } catch (e) { /* sin almacenamiento */ }
    return c;
  }
  function olvidarCodigo() { try { localStorage.removeItem(CLAVE_CODIGO); localStorage.removeItem(CLAVE_NUMERO); } catch (e) { /* sin almacenamiento */ } }
  // Número de pedido que da el panel (100, 101…). Se recuerda junto al código de la tienda.
  const CLAVE_NUMERO = "copla-pedido-numero";
  function numeroGuardado(codigo) { try { const g = JSON.parse(localStorage.getItem(CLAVE_NUMERO) || "null"); return g && g.codigo === codigo ? g.numero : ""; } catch (e) { return ""; } }

  async function registrarPedido(codigo) {
    const form = $("[data-carrito-form]");
    const items = carrito.map((item) => {
      const info = buscarItem(item);
      if (!info) return null;
      const { producto, opcion } = info;
      const armar = opcion.armar || 0;
      return {
        id: producto.id, producto: producto.nombre, opcion: opcion.nombre, sabor: item.sabor || "",
        mezcla: armar ? (item.mezcla || leerMezcla(item.sabor)) : undefined,
        cantidad: item.cantidad, precio: tienePrecio(info.precio) ? info.precio : null,
      };
    }).filter(Boolean);
    if (!items.length) return codigo;
    const datos = {
      codigo, items,
      nombre: form.nombre.value.trim(),
      telefono: form.telefono ? form.telefono.value.trim() : "",
      entrega: form.entrega.value,
      retiro: form.entrega.value === "envio" ? "" : form.retiro.value,
      direccion: form.direccion.value.trim(),
      nota: form.nota.value.trim(),
    };
    // Devuelve el número de pedido del panel; si la web no responde a tiempo, el código de la tienda (el pedido igual sale por WhatsApp).
    try {
      const corte = new AbortController();
      const reloj = setTimeout(() => corte.abort(), 4000);
      const r = await fetch("/api/pedidos", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(datos), signal: corte.signal });
      clearTimeout(reloj);
      const j = await r.json();
      if (j && j.ok && /^\d+$/.test(String(j.codigo || ""))) {
        try { localStorage.setItem(CLAVE_NUMERO, JSON.stringify({ codigo, numero: String(j.codigo) })); } catch (e) { /* sin almacenamiento */ }
        return String(j.codigo);
      }
    } catch (e) { /* sin conexión o tardó: sigue con el código */ }
    return numeroGuardado(codigo) || codigo;
  }

  /* ---------- Mensaje de WhatsApp ---------- */
  function armarMensaje(codigo) {
    const form = $("[data-carrito-form]");
    const nombre = form.nombre.value.trim();
    const delivery = form.entrega.value === "envio";
    const direccion = form.direccion.value.trim();
    const entrega = delivery
      ? `Envío a domicilio${direccion ? ` a ${direccion}` : " (te paso la dirección)"}`
      : `Retiro en ${form.retiro.value || "una de sus zonas"}`;
    const nota = form.nota.value.trim();
    const { total, faltanPrecios } = calcularTotales();

    const lineas = ["¡Hola COPLA! 👋 Quiero hacer este pedido:", ...(codigo ? [`Pedido N° ${codigo}`] : []), ""];
    carrito.forEach((item) => {
      const info = buscarItem(item);
      if (!info) return;
      const { producto, opcion } = info;
      const detalle = [opcion.nombre, item.sabor].filter(Boolean).join(", ");
      const subtotal = tienePrecio(info.precio) ? precioTexto(info.precio * item.cantidad) : (CONFIG.textoSinPrecio || "A confirmar").toLowerCase();
      lineas.push(`• ${item.cantidad} × ${producto.nombre} (${detalle}): ${subtotal}`);
    });
    lineas.push("");
    if (faltanPrecios) {
      lineas.push(total > 0 ? `*Total parcial: ${precioTexto(total)}* (hay precios a confirmar)` : "*Total: a confirmar*");
    } else {
      lineas.push(`*Total: ${precioTexto(total)}*`);
    }
    lineas.push("");
    if (nombre) lineas.push(`Nombre: ${nombre}`);
    const telefono = form.telefono ? form.telefono.value.trim() : "";
    if (telefono) lineas.push(`Teléfono: ${telefono}`);
    lineas.push(`Entrega: ${entrega}`);
    if (nota) lineas.push(`Comentarios: ${nota}`);
    lineas.push("", "¿Coordinamos la entrega? ¡Gracias!");
    return lineas.join("\n");
  }

  function numeroWhatsApp() {
    return String(CONFIG.whatsapp || "").replace(/\D/g, "");
  }

  function linkWhatsApp(texto) {
    const numero = numeroWhatsApp();
    const base = numero ? `https://wa.me/${numero}` : "https://wa.me/";
    return texto ? `${base}?text=${encodeURIComponent(texto)}` : base;
  }

  /* ---------- Contacto y pie ---------- */
  function pintarContacto() {
    const saludo = "¡Hola COPLA! Quería hacerles una consulta.";
    $$("[data-wa-link]").forEach((a) => { a.href = linkWhatsApp(saludo); });
    $("[data-wa-item]").hidden = numeroWhatsApp() === "";

    // Instagram: el ícono se muestra siempre; el enlace se activa al cargar el usuario.
    const ig = String(CONFIG.instagram || "").replace(/^@/, "").trim();
    const enlaceIg = $("[data-instagram-link]");
    if (ig) {
      enlaceIg.href = `https://instagram.com/${encodeURIComponent(ig)}`;
      $("[data-instagram-texto]").textContent = "Seguinos";
    } else {
      enlaceIg.removeAttribute("href");
      enlaceIg.removeAttribute("target");
      enlaceIg.classList.add("acceso-pronto");
      $("[data-instagram-texto]").textContent = "Muy pronto";
    }
    const fb = String(CONFIG.facebook || "").trim();
    if (fb) $("[data-facebook-link]").href = fb;
    $("[data-facebook-item]").hidden = !fb;

    $("[data-anio]").textContent = new Date().getFullYear();
  }

  function zonasRetiro() {
    const e = CONFIG.entregas || {};
    return (e.zonas || []).filter((z) => z && z.nombre);
  }

  function hayDelivery() {
    const d = (CONFIG.entregas || {}).delivery;
    return !!(d && d.activo);
  }

  function textoZonaGratis() {
    return (CONFIG.entregas || {}).zonaGratis || "nuestras zonas";
  }

  function unirLista(items, conector = "y") {
    if (items.length < 2) return items.join("");
    return items.slice(0, -1).join(", ") + ` ${conector} ` + items[items.length - 1];
  }

  // Formulario del carrito: retiro o delivery.
  function prepararEntrega() {
    const form = $("[data-carrito-form]");
    const select = $("[data-select-retiro]");
    const zonas = zonasRetiro();
    select.innerHTML = zonas.map((z) => `<option>${escapar(z.nombre)}</option>`).join("");
    if (!zonas.length) {
      form.querySelector('input[value="retiro"]').closest("label").hidden = true;
      form.querySelector('input[value="envio"]').checked = true;
    }
    const actualizar = () => {
      const delivery = form.entrega.value === "envio";
      $("[data-campo-retiro]").hidden = delivery || !zonas.length;
      $("[data-campo-delivery]").hidden = !delivery;
    };
    const nombres = unirLista(zonas.map((z) => z.nombre), "o");
    $("[data-ayuda-envio]").textContent = zonas.length
      ? `Gratis dentro de ${textoZonaGratis()} de ${nombres}. Si estás más lejos, coordinamos el envío por WhatsApp.`
      : "";
    form.addEventListener("change", actualizar);
    actualizar();
  }

  // Funciones que usa Copo (js/asistente.js).
  window.COPLA = {
    abrirCarrito: () => $("[data-abrir-carrito]").click(),
    zonasRetiro,
    hayDelivery,
    unirLista,
    textoZonaGratis,
    hayWhatsApp: () => numeroWhatsApp() !== "",
    linkWhatsApp,
    precioTexto,
    unidadesEnCarrito: () => calcularTotales().unidades,
  };

  /* ---------- Aviso breve ---------- */
  let temporizador;
  function avisar(texto) {
    const toast = $("[data-toast]");
    toast.textContent = texto;
    toast.classList.add("visible");
    clearTimeout(temporizador);
    temporizador = setTimeout(() => toast.classList.remove("visible"), 2200);
  }

  pintarTienda();
  pintarProximamente();
  pintarContacto();
  prepararEntrega();
  enlazarCarrito();
  pintarCarrito();
})();
