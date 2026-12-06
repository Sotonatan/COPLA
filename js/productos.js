/* ==========================================================
   CATÁLOGO DE PRODUCTOS
   ----------------------------------------------------------
   Para cambiar un PRECIO: editá el número en "precio"
     (sin puntos ni "$"). Ejemplo: precio: 4500
     Si lo dejás en null se muestra "A confirmar".

   Para agregar una FOTO: subí la imagen a la carpeta
     img/productos/ y escribí su nombre en "foto".
     Ejemplo: foto: "img/productos/empanadas.jpg"
     Si "foto" está vacío se muestra a Copo, la mascota.

   Para agregar un producto nuevo: copiá un bloque { ... },
     pegalo debajo y cambiá sus datos. El "id" no se puede
     repetir.

   Colores disponibles: "naranja", "rosa", "verde",
     "amarillo", "lima", "azul".

   Al final está la lista PRÓXIMAMENTE: productos que se
     muestran sin botón de compra. Para pasarlos a la tienda,
     movelos a la lista de arriba y sumales "opciones".
   ========================================================== */
window.COPLA_PRODUCTOS = [
  {
    id: "empanadas",
    nombre: "Empanadas · Línea clásica",
    titulo: "Empanadas",
    subtitulo: "Línea clásica",
    descripcion: "Las de siempre, caseras y de relleno generoso. Del freezer al horno en minutos.",
    color: "naranja",
    foto: "img/productos/empanadas.jpg?v=6",
    copo: "img/copo/copo-empanada.png",
    etiqueta: "Favorita",
    // "sabores": primero los de esta línea (los primeros "linea") y después
    // los de la otra línea, para poder mezclar en la misma bandeja.
    sabores: ["Carne", "Pollo", "Jamón y queso", "Cebolla y queso",
              "Soja", "Carne cortada a cuchillo"],
    linea: 4,
    otraLinea: "Sumá de la Línea COPLA",
    // PRECIO DE LAS EMPANADAS: se carga la DOCENA de cada gusto.
    // Cada empanada vale docena ÷ 12, así se pueden mezclar gustos.
    // La media docena suma "recargoMedia": media docena = docena ÷ 2 + recargo.
    // null = precio a confirmar (se muestra pero no se puede elegir).
    preciosDocena: {
      "Carne": null,
      "Pollo": 12000,
      "Jamón y queso": 10000,
      "Cebolla y queso": 9000,
      "Soja": 10000,
      "Carne cortada a cuchillo": 15000,
    },
    recargoMedia: 1000,
    opciones: [
      { nombre: "Media docena", precio: null, armar: 6 },
      { nombre: "Docena", precio: null, armar: 12 },
    ],
  },
  {
    id: "empanadas-copla",
    nombre: "Empanadas · Línea COPLA",
    titulo: "Empanadas",
    subtitulo: "Línea COPLA",
    descripcion: "Nuestros gustos de autor, con el sello de la casa.",
    color: "azul",
    foto: "img/productos/empanadas.jpg?v=6",
    copo: "img/copo/copo-empanada.png",
    etiqueta: "De la casa",
    sabores: ["Soja", "Carne cortada a cuchillo", "Bondiola", "Roquefort y nuez",
              "Carne", "Pollo", "Jamón y queso", "Cebolla y queso"],
    linea: 4,
    otraLinea: "Sumá de la Línea clásica",
    saboresPronto: ["Bondiola", "Roquefort y nuez"],
    preciosDocena: {
      "Soja": 10000,
      "Carne cortada a cuchillo": 15000,
      "Bondiola": null,
      "Roquefort y nuez": null,
      "Carne": null,
      "Pollo": 12000,
      "Jamón y queso": 10000,
      "Cebolla y queso": 9000,
    },
    recargoMedia: 1000,
    opciones: [
      { nombre: "Media docena", precio: null, armar: 6 },
      { nombre: "Docena", precio: null, armar: 12 },
    ],
  },
  {
    id: "pizzas",
    nombre: "Pizzas y pizzetas",
    descripcion: "Masa casera y salsa de verdad. Para la cena de la semana o la juntada del finde.",
    color: "rosa",
    foto: "img/productos/pizzas.jpg?v=2",
    copo: "img/copo/copo-pizza.png",
    etiqueta: "",
    sabores: ["Muzzarella", "Jamón y queso", "Fugazzeta", "Napolitana"],
    // Cada presentación puede tener sus propios sabores ("sabores" dentro de la opción).
    opciones: [
      { nombre: "Pizza x unidad", precio: 9500, sabores: ["Muzzarella", "Jamón y queso", "Fugazzeta", "Napolitana"] },
      { nombre: "Pizzeta x unidad", precio: 5000, sabores: ["Muzzarella", "Especial", "Fugazzeta", "Napolitana"] },
    ],
  },
  {
    id: "tartines",
    nombre: "Tartines",
    descripcion: "Tartas individuales bien doradas, listas para el horno. Una porción justa para cualquier día.",
    color: "azul",
    foto: "img/productos/tartines.jpg?v=5",
    copo: "img/copo/copo-saludo.png",
    etiqueta: "Nuevo",
    sabores: ["Atún", "Choclo", "Espinaca y queso"],
    opciones: [
      { nombre: "x unidad", precio: 4000 },
    ],
  },
  {
    id: "medias-tartas",
    nombre: "Medias tartas",
    descripcion: "Los sabores de nuestros tartines en tamaño para compartir. Del freezer al horno y a la mesa.",
    color: "naranja",
    foto: "img/productos/medias-tartas.jpg?v=4",
    copo: "img/copo/copo-saludo.png",
    etiqueta: "Nuevo",
    sabores: ["Atún", "Choclo", "Espinaca y queso", "Jamón y queso"],
    opciones: [
      { nombre: "x unidad", precio: 6500 },
    ],
  },
  {
    id: "hamburguesitas",
    nombre: "Hamburguesitas Veggie",
    descripcion: "Livianas, sabrosas y separadas una por una para cocinar solo las que necesitás.",
    color: "verde",
    foto: "img/productos/hamburguesitas.jpg?v=3",
    copo: "img/copo/copo-hamburguesa.png",
    etiqueta: "",
    sabores: ["Lenteja", "Arvejas", "Garbanzos", "Soja", "Berenjena", "Remolacha", "Zapallo"],
    // Cada bolsa se arma con los gustos que la persona elija.
    opciones: [
      { nombre: "Media docena", precio: 4000, armar: 6 },
      { nombre: "Docena", precio: 8000, armar: 12 },
    ],
  },
  {
    id: "falafel",
    nombre: "Falafel",
    descripcion: "Bocaditos caseros de garbanzo, en bolsa de 10 unidades.",
    color: "azul",
    foto: "img/productos/falafel.jpg",
    copo: "img/copo/copo-saludo.png",
    etiqueta: "Nuevo",
    sabores: ["Garbanzo"],
    opciones: [
      { nombre: "x10 unidades", precio: 4500 },
    ],
  },
  {
    id: "chipacitos",
    nombre: "Chipacitos",
    descripcion: "Bien quesudos y doraditos. El mate nunca estuvo tan bien acompañado.",
    color: "amarillo",
    foto: "img/productos/chipacitos.jpg?v=5",
    copo: "img/copo/copo-chipacitos.png",
    etiqueta: "",
    sabores: [],
    opciones: [
      { nombre: "Bolsa 500 g", precio: 8000 },
      { nombre: "Bolsa 1 kg", precio: 13000 },
    ],
  },
];

window.COPLA_PROXIMAMENTE = [
  {
    nombre: "Yogurth natural",
    descripcion: "Cremoso y casero, como el de la abuela.",
    color: "rosa",
    foto: "img/productos/yogurth.jpg",
  },
  {
    nombre: "Condimentos",
    descripcion: "Orégano, cúrcuma, pimentón, provenzal y nuez moscada.",
    color: "azul",
    foto: "img/productos/condimentos.jpg",
  },
  {
    nombre: "Conservas",
    descripcion: "Caseras y en frasco, para darle sabor a la picada o a cualquier comida.",
    color: "naranja",
    foto: "img/productos/conservas.jpg",
  },
  {
    nombre: "Bomboncitos y cuchareables",
    descripcion: "Bomboncitos de banana bañados en chocolate y vasitos de 200 ml: cheesecake, chocotorta y tiramisú.",
    color: "lima",
    foto: "img/productos/postres.jpg?v=3",
  },
];
