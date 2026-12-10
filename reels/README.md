# Reels de COPLA

Todo lo que hace falta para editar los reels de @coplacongelados con [/editar-reel](https://github.com/nicolebrener/editar-reel)
(skill de Claude de Nicole Brener, licencia MIT): grabás los clips con el celu, se los pasás a Claude y te devuelve
el reel terminado con los colores, la letra, el logo y el tono de COPLA.

## Usarlo en Claude chat (claude.ai)

1. Descargá `editar-reel-copla.zip` de esta carpeta.
2. En claude.ai: **Configuración → Capacidades**. Activá **Ejecución de código y creación de archivos** y
   **acceso a la red** (Whisper baja su modelo de huggingface.co y el render usa npm). Después, en **Skills**,
   tocá **Subir skill** y elegí el zip.
3. En la conversación o el proyecto de COPLA, subí los clips y escribí: *"armá el reel con estos clips"*.

Claude chat tiene límites que Claude Code no tiene: el tamaño de los archivos que podés subir (los clips 4K del
iPhone pesan mucho; si no entran, exportalos en 1080) y el tiempo de cada tarea (el render en 4K puede no
alcanzar). Si algo de eso corta, la skill te lo dice y te entrega lo que pudo hacer.

## Usarlo en Claude Code (lo más completo)

Funciona entero: render en 4K, estudio en vivo y archivos grandes. En una sesión de Claude Code con este repo, pedile:
*"instalá la skill de reels de reels/editar-reel-copla.zip y armá el reel con estos clips"*. O a mano:

```bash
unzip reels/editar-reel-copla.zip -d ~/.claude/skills/
```

y después `/editar-reel-copla`.

## Qué hay en esta carpeta

| Archivo | Para qué |
|---|---|
| `config.json` | Nombre e Instagram de la tarjeta de perfil, y los colores de los subtítulos |
| `reel-base.json` | El look de los reels: letra, colores de los destacados, color de imagen, sonidos |
| `marca.json` | Quién es COPLA, a quién le habla y las reglas de estilo que sigue Claude al planear el reel |
| `avatar.jpg` | La foto de la tarjeta de Instagram del cierre |
| `stickers/` | PNG sin fondo de la marca para usar en los reels |
| `voz/` | Muestra de la voz en off de COPLA (Cande, de ElevenLabs). Los ajustes están en `marca.json` → `voz` |
| `INSTRUCCIONES-SKILL.md` | Lo que se le suma a la skill: cómo usar la marca y cómo trabajar en Claude chat |
| `armar-skill.py` | Arma `editar-reel-copla.zip` con todo lo anterior |
| `editar-reel-copla.zip` | La skill lista para subir |

## Cambiar algo

Editá `config.json`, `reel-base.json`, `marca.json`, los stickers o la voz, y volvé a armar el zip:

```bash
python3 reels/armar-skill.py
```

Después subí el zip nuevo a Claude chat (reemplaza al anterior). Para pasar a una versión nueva de editar-reel,
cambiá `EDITAR_REEL_COMMIT` en `armar-skill.py`.
