## Marca de esta skill

Esta copia de /editar-reel ya viene con la marca puesta: no preguntes nombre, Instagram ni colores.
- `SK/config.json`: nombre, usuario de Instagram y colores de la marca. No lo reescribas en el Paso 0.
- `SK/brand/marca.json`: quién es la marca, a quién le habla y las notas de estilo (`notas`). Leelo antes de
  planear el reel: los textos de escenas, títulos y stickers tienen que sonar a la marca.
- `SK/brand/reel-base.json`: el look de la marca. Al escribir `reel.json`, empezá copiando estas claves
  (`captions`, `titleFont`, `grade`, `sfx`...) y sumale los inserts de ese reel. Si la persona pide otro look
  para un reel puntual, cambialo en ese `reel.json`, no acá.
- `SK/brand/avatar.jpg`: al crear el proyecto copialo a `<proyecto>/assets/avatar.jpg` (lo usa la tarjeta de
  perfil del cierre).
- `SK/brand/stickers/` (si existe): PNG sin fondo de la marca. Copiá los que uses a `<proyecto>/assets/` y
  ponelos como `{"type": "image", "mode": "sticker", "src": "assets/<archivo>.png", ...}`.

## Voz en off (locución)

Cuando el reel lleva voz en off y no la graba la persona, la voz de COPLA es **Cande** (ElevenLabs), con los
datos de `marca.json` → `voz`. `SK/brand/voz/cande-muestra.mp3` es una muestra de cómo tiene que sonar.
- Si no tenés acceso a ElevenLabs, armale a la persona el texto listo para pegar: una frase por línea, números
  escritos en letras ("dos mil veintiséis"), y decile qué voz y qué ajustes elegir (modelo, Stability 50 %,
  Similarity 75 %). Ella lo genera y te sube el MP3.
- ElevenLabs no respeta bien las pausas largas: no dependas de `<break>`. Transcribí el MP3 con marcas de tiempo
  (Whisper), cortalo en los silencios entre frases y ubicá cada frase en su toma, con las pausas que pida el guion.
- La música baja debajo de la voz (sidechain) y sube en las pausas. Los subtítulos se sacan de la voz ya ubicada,
  y si se pide un SRT, que coincida con los subtítulos de pantalla.
- No uses voces sintéticas gratuitas (Piper y similares) para un reel final: a COPLA le sonaron robóticas.

## Si estás en Claude chat (claude.ai) y no en Claude Code

Te das cuenta porque los archivos que sube la persona están en `/mnt/user-data/uploads` y no hay `~/Desktop`.
- `SK` es la carpeta donde está este SKILL.md (buscala con `find / -name SKILL.md -path "*editar-reel*" 2>/dev/null`).
  Si es de solo lectura, copiala entera a `/tmp/editar-reel` y usá esa como `SK`.
- Clips: los que subió la persona, en `/mnt/user-data/uploads`. Proyecto: `/tmp/reel-edits/<slug>`.
  Entregá los renders copiándolos a `/mnt/user-data/outputs/` (así aparecen para descargar).
- Antes de cualquier script exportá:
  `export HF_HUB_DISABLE_XET=1 ONNXRUNTIME_NODE_INSTALL_CUDA=skip`
  (el primero hace que Whisper baje bien sus modelos; el segundo evita que HyperFrames intente bajar
  binarios de GPU y falle la instalación).
- Si `setup.py` dice que falta ffmpeg: `pip install static-ffmpeg && static_ffmpeg_paths` y agregá esa carpeta
  al PATH. Si dice que falta gsap (sin acceso a jsdelivr): `cd /tmp && npm pack gsap@3.13.0 && tar xzf
  gsap-3.13.0.tgz && mkdir -p SK/assets/vendor && cp package/dist/gsap.min.js SK/assets/vendor/`.
- Para ahorrar tiempo usá Whisper `small` también para el corte final: poné `"whisperModelFinal": "small"` en
  `SK/config.json` si ves que `medium` tarda demasiado o no baja.
- Si Whisper no puede bajar el modelo (Hugging Face bloqueado) o HyperFrames no consigue Chromium, no inventes
  un resultado: decile a la persona en una línea qué falta (permitir el acceso a la red en
  Configuración > Capacidades, o editar el reel en Claude Code) y entregale lo que sí se pudo hacer: el guion
  con las mejores tomas (`edl.json`), los subtítulos corregidos y el plan del reel.
- Claude chat limita el tamaño de lo que se sube: si los clips 4K del celu no entran, pedí que los mande
  exportados en 1080 (el reel sale igual, con menos definición) o que use Claude Code.
- Si el render en 4K corta por tiempo, renderizá en 1080 (sacá `--resolution portrait-4k`) y avisá que esa
  versión es en 1080.

## Videos de marionetas (historias con personas recortadas que caminan y charlan)

- El sol y la luna van siempre con efecto sticker: dibujo azul marino con borde blanco y una sombra suave.
  Usá `SK/brand/stickers/sol-y-luna-sticker.png` (ya tiene el borde), chiquito, abajo al centro, todo el video.
- Las charlas van en globitos de historieta (borde negro dibujado a mano) con la letra DynaPuff, texto en azul
  marino #084C73: primero aparece "…" como si escribiera y después el mensaje con la hora ("21:07 ✓✓").
