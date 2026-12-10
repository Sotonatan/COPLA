"""Arma la skill /editar-reel con la marca de este repo, lista para subir a Claude chat o instalar en Claude Code.

Uso (desde la raíz del repo):
    python3 reels/armar-skill.py

Qué hace:
  1. Baja editar-reel (https://github.com/nicolebrener/editar-reel, licencia MIT) en la versión fijada abajo.
  2. Le agrega la marca: reels/config.json (nombre, Instagram, colores), reels/reel-base.json (el look),
     reels/avatar.jpg (la foto de la tarjeta de perfil), reels/stickers/ y reels/voz/ si existen.
  3. Le cambia el nombre (editar-reel-<marca>) y le suma las instrucciones de la marca y de Claude chat.
  4. Deja reels/editar-reel-<marca>.zip: ese archivo se sube en Claude chat (Configuración > Capacidades > Skills).

Para actualizar a una versión nueva de editar-reel, cambiá EDITAR_REEL_COMMIT y volvé a correrlo.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile

EDITAR_REEL_REPO = 'https://github.com/nicolebrener/editar-reel'
EDITAR_REEL_COMMIT = '3849171'   # versión probada: armó y renderizó un reel de prueba en 4K

HERE = os.path.dirname(os.path.abspath(__file__))
MARCA = json.load(open(os.path.join(HERE, 'marca.json'), encoding='utf-8'))
SLUG = MARCA['slug']
SKILL_NAME = f'editar-reel-{SLUG}'
SKIP = {'.git', '.venv', 'config.json', '__pycache__', '.pixabay_key', '.pexels_key'}


def run(*args, cwd=None):
    subprocess.run(list(args), cwd=cwd, check=True)


def fetch(dest):
    run('git', 'clone', '-q', '--depth', '100', EDITAR_REEL_REPO, dest)
    run('git', '-c', 'advice.detachedHead=false', 'checkout', '-q', EDITAR_REEL_COMMIT, cwd=dest)


# Arreglos chicos a editar-reel que todavía no están en el original: (archivo, texto viejo, texto nuevo).
PARCHES = [
    # con un color de imagen (grade), el video de grano no tenía id: HyperFrames lo dejaba congelado y el lint
    # daba error media_missing_id
    ('scripts/build.py', '<div class="layer" id="grain"><video class="clip" src=',
     '<div class="layer" id="grain"><video id="grain-video" class="clip" src='),
]


def aplicar_parches(out):
    for rel, viejo, nuevo in PARCHES:
        path = os.path.join(out, rel)
        text = open(path, encoding='utf-8').read()
        if nuevo in text:
            continue
        if viejo not in text:
            sys.exit(f'el parche de {rel} ya no aplica: revisalo en PARCHES')
        open(path, 'w', encoding='utf-8').write(text.replace(viejo, nuevo, 1))


def patch_skill_md(path):
    text = open(path, encoding='utf-8').read()
    body = text.split('\n---\n', 1)[1]          # todo lo que viene después del frontmatter
    head = (f'---\nname: {SKILL_NAME}\n'
            f'description: {MARCA["descripcion"]}\n---\n')
    marca = open(os.path.join(HERE, 'INSTRUCCIONES-SKILL.md'), encoding='utf-8').read()
    # las instrucciones de la marca y de Claude chat van antes del "Paso 0"
    body = body.replace('## Paso 0:', marca.strip() + '\n\n## Paso 0:', 1)
    open(path, 'w', encoding='utf-8').write(head + body)


def main():
    tmp = tempfile.mkdtemp()
    src = os.path.join(tmp, 'src')
    fetch(src)
    out = os.path.join(tmp, SKILL_NAME)
    shutil.copytree(src, out, ignore=lambda d, names: [n for n in names if n in SKIP])

    # marca
    shutil.copy(os.path.join(HERE, 'config.json'), os.path.join(out, 'config.json'))
    brand = os.path.join(out, 'brand')
    os.makedirs(brand)
    for name in ('reel-base.json', 'avatar.jpg', 'marca.json'):
        shutil.copy(os.path.join(HERE, name), os.path.join(brand, name))
    stickers = os.path.join(HERE, 'stickers')
    if os.path.isdir(stickers):
        shutil.copytree(stickers, os.path.join(brand, 'stickers'))
    voz = os.path.join(HERE, 'voz')
    if os.path.isdir(voz):
        shutil.copytree(voz, os.path.join(brand, 'voz'))
    aplicar_parches(out)
    patch_skill_md(os.path.join(out, 'SKILL.md'))

    zip_path = os.path.join(HERE, f'{SKILL_NAME}.zip')
    if os.path.exists(zip_path):
        os.remove(zip_path)
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as z:
        for root, _, files in os.walk(out):
            for f in sorted(files):
                full = os.path.join(root, f)
                z.write(full, os.path.relpath(full, tmp))   # la carpeta de adentro se llama como la skill
    shutil.rmtree(tmp)
    print(f'OK {os.path.relpath(zip_path)} ({os.path.getsize(zip_path) / 1e6:.1f} MB)')


if __name__ == '__main__':
    sys.exit(main())
