"""Genera el mapa de la nave en formato Tiled: public/assets/maps/nave.json y nave.tmx.

La distribución está en distribucion.py y los sprites salen de generar_sprites.py.
Para cambiar el mapa: edita esos ficheros y vuelve a ejecutar, desde frontend/:

    python3 scripts/mapa/generar_sprites.py
    python3 scripts/mapa/generar_mapa.py
    cd ../backend && node scripts/exportar-zonas.mjs      # zonas y consolas al servidor

El .tmx se puede abrir en Tiled para mirarlo, pero los cambios se hacen aquí.
"""
import json
import random
from collections import deque
from pathlib import Path
from xml.sax.saxutils import escape

import distribucion as D

AQUI = Path(__file__).resolve().parent
MAPAS = AQUI.parent.parent / 'public' / 'assets' / 'maps'
SPR = json.loads((AQUI / 'sprites.json').read_text())
T = SPR['tiles']
TILE = D.TILE

# ---------- Tilesets (mismo orden que en el mapa: el gid depende de él) ----------
GID_CASCO = 1
GID_CONSOLA = GID_CASCO + SPR['total']
GID_INTERCOM = GID_CONSOLA + 2
GID_DECOR = GID_INTERCOM + 2

# Imágenes de decoración: (fichero, ancho px, alto px). Las del pack original + las nuevas.
DECOR_ORIGINAL = {
    'servidor': (64, 32), 'rack': (32, 32), 'rejilla-ventilacion': (96, 32),
    'franja-peligro': (32, 32), 'extintor': (32, 32), 'senal-radiacion': (32, 32),
    'senal-peligro': (32, 32), 'panel-energia': (32, 32),
}
DECOR = {**DECOR_ORIGINAL, **{k: tuple(v) for k, v in SPR['objetos'].items()}}
DECOR_IDS = {nombre: i for i, nombre in enumerate(DECOR)}

# Muebles grandes que no se pueden atravesar (se pone un tile invisible en «paredes»)
SOLIDOS = {'nucleo-reactor', 'turbina', 'camilla', 'tanques-oxigeno', 'cajas-apiladas',
           'capsula-escape', 'puesto-mando', 'servidor'}

# Objetos que van colgados en la pared (se ponen en una celda de pared, nunca en el suelo)
DE_PARED = {'extintor', 'senal-radiacion', 'senal-peligro', 'panel-energia', 'rejilla-ventilacion',
            'botiquin', 'franja-peligro', 'ventanal'}

# ---------- Decoración: (objeto, columna, fila) = esquina superior izquierda ----------
# Lo de pared va en la pared de ARRIBA de cada sala (es la que se ve de frente).
DECORACION = [
    # Reactor: el núcleo en el centro y señales de radiación a los lados de la puerta
    ('nucleo-reactor', 18, 11), ('tuberias', 15, 14), ('servidor', 22, 14),
    ('senal-radiacion', 18, 9), ('senal-radiacion', 21, 9),
    # Motores: tres turbinas contra el casco
    ('turbina', 3, 8), ('turbina', 3, 11), ('turbina', 3, 14), ('tuberias', 6, 17), ('rack', 9, 7),
    ('senal-peligro', 6, 6), ('extintor', 8, 6),
    # Puente: ventanales de proa, puestos de mando y asientos
    *[('ventanal', 36, y) for y in range(8, 17)],
    ('puesto-mando', 35, 9), ('puesto-mando', 35, 14),
    ('asiento-piloto', 34, 9), ('asiento-piloto', 34, 10), ('asiento-piloto', 34, 14), ('asiento-piloto', 34, 15),
    ('panel-energia', 31, 6), ('panel-energia', 32, 6), ('extintor', 34, 6),
    # Comunicaciones: radar y antenas
    ('radar', 14, 2), ('antena', 16, 2), ('antena', 17, 2), ('rack', 12, 5),
    ('extintor', 17, 1), ('panel-energia', 19, 1),
    # Soporte vital: tanques de O₂ e hidroponía
    ('tanques-oxigeno', 21, 2), ('tanques-oxigeno', 22, 2),
    ('hidroponia', 21, 5), ('hidroponia', 26, 5), ('hidroponia', 27, 5),
    ('rejilla-ventilacion', 25, 1),
    # Enfermería: camillas y monitores; botiquines y extintor en la pared
    ('camilla', 12, 21), ('camilla', 14, 21), ('camilla', 18, 21),
    ('monitor-medico', 13, 21), ('monitor-medico', 19, 21),
    ('botiquin', 19, 18), ('extintor', 17, 18),
    # Bodega: cajas y cápsula de escape
    ('cajas-apiladas', 21, 21), ('cajas-apiladas', 26, 21), ('capsula-escape', 23, 22),
    ('caja', 21, 19), ('caja', 27, 19), ('extintor', 26, 18),
    # Pasillo: balizas en las esquinas del anillo y extintores en sus paredes
    ('baliza', 12, 7), ('baliza', 27, 7), ('baliza', 12, 17), ('baliza', 27, 17),
    ('extintor', 20, 6), ('extintor', 17, 15),
]


def gid(nombre):
    return GID_CASCO + T[nombre]


def construir():
    rnd = random.Random(42)  # siempre el mismo mapa
    trans = D.transitables()
    pared = D.paredes(trans)
    N = D.ANCHO * D.ALTO

    suelo = [0] * N
    paredes = [0] * N
    deco = [0] * N
    idx = lambda x, y: y * D.ANCHO + x  # noqa: E731

    # ---------- 1. Espacio con estrellas ----------
    estrellas = ['espacio-0'] * 10 + ['espacio-1'] * 3 + ['espacio-2'] * 2 + ['espacio-3', 'espacio-4', 'espacio-estrella']
    for y in range(D.ALTO):
        for x in range(D.ANCHO):
            suelo[idx(x, y)] = gid(rnd.choice(estrellas))

    # ---------- 2. Casco: anillo de planchas alrededor de las paredes ----------
    casco = set()
    for (x, y) in pared:
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                c = (x + dx, y + dy)
                if c not in pared and c not in trans and 0 <= c[0] < D.ANCHO and 0 <= c[1] < D.ALTO:
                    casco.add(c)
    # Proa afilada a la derecha del puente
    for y in range(9, 16):
        casco.add((38, y))
    for y in range(11, 14):
        casco.add((39, y))
    for (x, y) in casco:
        suelo[idx(x, y)] = gid('casco-0' if (x + y) % 2 else 'casco-1')
    # Franja roja de la nave arriba y abajo
    for x in range(12, 28):
        suelo[idx(x, 0)] = gid('casco-franja')
        suelo[idx(x, 24)] = gid('casco-franja')
    # Motores: toberas y llamas en la popa
    for y in (8, 10, 12, 14, 16):
        suelo[idx(1, y)] = gid('tobera')
        suelo[idx(0, y)] = gid('llama-0' if y % 4 else 'llama-1')
    # Luces de navegación: roja a babor (arriba), verde a estribor (abajo), blanca en la proa
    suelo[idx(11, 0)] = gid('casco-luz-roja')
    suelo[idx(28, 0)] = gid('casco-luz-roja')
    suelo[idx(11, 24)] = gid('casco-luz-verde')
    suelo[idx(28, 24)] = gid('casco-luz-verde')
    suelo[idx(39, 12)] = gid('casco-luz-verde')

    # ---------- 3. Suelos de cada sala ----------
    def pintar(rect, tipo):
        for (x, y) in D.celdas(rect):
            v = 1 if rnd.random() < 0.18 else 0
            suelo[idx(x, y)] = gid(f'suelo-{tipo}-{v}')

    for r in D.ANILLO:
        pintar(r, 'pasillo')
    for s in D.SALAS.values():
        pintar(s['rect'], s['suelo'])
    pintar(D.BODEGA['rect'], D.BODEGA['suelo'])
    # Línea guía en el centro del anillo (tramos horizontales)
    for x in range(14, 26):
        suelo[idx(x, 8)] = gid('suelo-pasillo-1')
        suelo[idx(x, 16)] = gid('suelo-pasillo-1')
    for r in D.PUERTAS:
        for (x, y) in D.celdas(r):
            suelo[idx(x, y)] = gid('umbral')

    # ---------- 4. Paredes con autotile (N*8 + E*4 + S*2 + O) ----------
    for (x, y) in pared:
        m = ((x, y - 1) in pared) * 8 + ((x + 1, y) in pared) * 4 + ((x, y + 1) in pared) * 2 + ((x - 1, y) in pared)
        paredes[idx(x, y)] = gid(f'pared-{m}')

    # ---------- 5. Decoración y muebles sólidos ----------
    bloqueadas = set()
    puertas = set().union(*(D.celdas(r) for r in D.PUERTAS))
    # Celdas de pared donde mapa.js escribe el nombre de cada sala (≈7 px por letra)
    rotulos = set()
    for s in D.SALAS.values():
        sx, sy = s['rect'][:2]
        fin = sx * TILE + 8 + len(s['nombre']) * 7
        rotulos |= {(c, sy - 1) for c in range(sx, fin // TILE + 1)}
    for nombre, x, y in DECORACION:
        assert (x, y) not in puertas, f'{nombre} en {(x, y)} tapa una puerta'
        if nombre in DE_PARED:
            w, h = DECOR[nombre]
            ocupa = {(x + i, y + j) for i in range(w // TILE) for j in range(h // TILE)}
            assert ocupa <= pared - puertas, f'{nombre} en {(x, y)} tiene que ir entero en una pared'
        else:
            assert (x, y) in trans, f'{nombre} en {(x, y)} está fuera del suelo'
        assert deco[idx(x, y)] == 0, f'Dos objetos en {(x, y)}'
        assert (x, y) not in rotulos, f'{nombre} en {(x, y)} tapa el nombre de una sala'
        deco[idx(x, y)] = GID_DECOR + DECOR_IDS[nombre]
        if nombre in SOLIDOS:
            w, h = DECOR[nombre]
            for i in range(w // TILE):
                for j in range(h // TILE):
                    c = (x + i, y + j)
                    assert c in trans, f'{nombre} en {c} se sale de la sala'
                    bloqueadas.add(c)
                    paredes[idx(*c)] = gid('bloqueo')

    comprobar(trans - bloqueadas)
    return suelo, paredes, deco


def comprobar(libres):
    """Desde el spawn se tiene que llegar a todas las salas, consolas e intercoms."""
    vistos, cola = {D.SPAWN}, deque([D.SPAWN])
    while cola:
        x, y = cola.popleft()
        for c in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if c in libres and c not in vistos:
                vistos.add(c)
                cola.append(c)
    for sid, s in D.SALAS.items():
        assert D.celdas(s['rect']) & vistos, f'No se puede entrar en {sid}'
    for cid, (_, x, y) in {**D.CONSOLAS, **D.INTERCOMS}.items():
        assert (x, y) in vistos, f'No se llega a {cid} (está tapado por un mueble)'
    huecos = (libres - vistos)
    assert not huecos, f'Celdas encerradas por muebles: {sorted(huecos)}'


# =====================================================================
# Objetos de Tiled
# =====================================================================
def objetos():
    lista = []

    def nuevo(**o):
        o = {'id': len(lista) + 1, 'visible': True, 'rotation': 0, 'point': False, **o}
        lista.append(o)

    prop = lambda n, v: {'name': n, 'type': 'string', 'value': v}  # noqa: E731
    for sid, s in D.SALAS.items():
        x, y, w, h = s['rect']
        nuevo(name=sid, type='room', x=x * TILE, y=y * TILE, width=w * TILE, height=h * TILE,
              properties=[prop('nombre', s['nombre'])])
    for iid, (sala, x, y) in D.INTERCOMS.items():
        nuevo(name=iid, type='intercom', x=x * TILE, y=y * TILE, width=TILE, height=TILE,
              properties=[prop('roomZone', sala), {'name': 'radio', 'type': 'int', 'value': 64}])
    for cid, (sala, x, y) in D.CONSOLAS.items():
        nuevo(name=cid, type='console', x=x * TILE, y=y * TILE, width=TILE, height=TILE,
              properties=[prop('consoleId', cid), prop('roomZone', sala)])
    # Puertas automáticas: horizontales (2×1 tiles) o verticales (1×3 tiles)
    for n, (x, y, w, h) in enumerate(D.PUERTAS, 1):
        orientacion = 'h' if h == 1 else 'v'
        # el objeto ocupa todo el hueco (sirve para saber si hay alguien cerca);
        # el sprite se pinta en su esquina de arriba a la izquierda
        nuevo(name=f'puerta-{n}', type='door', x=x * TILE, y=y * TILE,
              width=w * TILE, height=h * TILE,
              properties=[prop('orientacion', orientacion)])
    sx, sy = D.SPAWN
    nuevo(name='spawn', type='spawn', x=sx * TILE + TILE // 2, y=sy * TILE + TILE // 2,
          width=0, height=0, point=True)
    return lista


def tilesets():
    return [
        {'firstgid': GID_CASCO, 'name': 'tileset-casco', 'tilewidth': 32, 'tileheight': 32,
         'tilecount': SPR['total'], 'columns': SPR['columnas'], 'image': '../tiles/tileset-casco.png',
         'imagewidth': SPR['columnas'] * 32, 'imageheight': -(-SPR['total'] // SPR['columnas']) * 32,
         'margin': 0, 'spacing': 0},
        {'firstgid': GID_CONSOLA, 'name': 'consola', 'tilewidth': 32, 'tileheight': 32, 'tilecount': 2,
         'columns': 2, 'image': '../objetos/consola.png', 'imagewidth': 64, 'imageheight': 32,
         'margin': 0, 'spacing': 0,
         'tiles': [{'id': 0, 'animation': [{'tileid': 0, 'duration': 500}, {'tileid': 1, 'duration': 500}]}]},
        {'firstgid': GID_INTERCOM, 'name': 'boton-intercom', 'tilewidth': 32, 'tileheight': 32, 'tilecount': 2,
         'columns': 2, 'image': '../objetos/boton-intercom.png', 'imagewidth': 64, 'imageheight': 32,
         'margin': 0, 'spacing': 0,
         'tiles': [{'id': 0, 'animation': [{'tileid': 0, 'duration': 2000}, {'tileid': 1, 'duration': 150}]}]},
        {'firstgid': GID_DECOR, 'name': 'objetos-decor', 'tilewidth': 32, 'tileheight': 32,
         'tilecount': len(DECOR), 'columns': 0, 'margin': 0, 'spacing': 0,
         'grid': {'orientation': 'orthogonal', 'width': 1, 'height': 1},
         'tiles': [{'id': i, 'image': f'../objetos/{n}.png', 'imagewidth': w, 'imageheight': h}
                   for n, i in DECOR_IDS.items() for (w, h) in [DECOR[n]]]},
    ]


def capa(id_, nombre, datos, props=None):
    c = {'id': id_, 'name': nombre, 'type': 'tilelayer', 'width': D.ANCHO, 'height': D.ALTO,
         'x': 0, 'y': 0, 'opacity': 1, 'visible': True, 'data': datos}
    if props:
        c['properties'] = props
    return c


def escribir_json(suelo, paredes, deco, objs):
    mapa = {
        'compressionlevel': -1, 'width': D.ANCHO, 'height': D.ALTO, 'tilewidth': TILE, 'tileheight': TILE,
        'orientation': 'orthogonal', 'renderorder': 'right-down', 'type': 'map', 'version': '1.10',
        'tiledversion': '1.11.0', 'infinite': False, 'nextlayerid': 5, 'nextobjectid': len(objs) + 1,
        'tilesets': tilesets(),
        'layers': [
            capa(1, 'suelo', suelo),
            capa(2, 'paredes', paredes, [{'name': 'colisiona', 'type': 'bool', 'value': True}]),
            capa(3, 'decoracion', deco),
            {'id': 4, 'name': 'objetos', 'type': 'objectgroup', 'x': 0, 'y': 0, 'opacity': 1,
             'visible': True, 'draworder': 'topdown', 'objects': objs},
        ],
    }
    (MAPAS / 'nave.json').write_text(json.dumps(mapa, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


def escribir_tmx(suelo, paredes, deco, objs):
    """El mismo mapa en el formato XML de Tiled, para poder abrirlo en el editor."""
    def csv(datos):
        filas = [','.join(str(v) for v in datos[y * D.ANCHO:(y + 1) * D.ANCHO]) for y in range(D.ALTO)]
        return ',\n'.join(filas)

    xml = ['<?xml version="1.0" encoding="UTF-8"?>',
           f'<map version="1.10" tiledversion="1.11.0" orientation="orthogonal" renderorder="right-down" '
           f'width="{D.ANCHO}" height="{D.ALTO}" tilewidth="{TILE}" tileheight="{TILE}" infinite="0" '
           f'nextlayerid="5" nextobjectid="{len(objs) + 1}">']
    for ts in tilesets():
        if 'image' in ts:
            xml.append(f' <tileset firstgid="{ts["firstgid"]}" name="{ts["name"]}" tilewidth="32" tileheight="32" '
                       f'tilecount="{ts["tilecount"]}" columns="{ts["columns"]}">')
            xml.append(f'  <image source="{ts["image"]}" width="{ts["imagewidth"]}" height="{ts["imageheight"]}"/>')
            for t in ts.get('tiles', []):
                xml.append(f'  <tile id="{t["id"]}">')
                xml.append('   <animation>')
                xml += [f'    <frame tileid="{f["tileid"]}" duration="{f["duration"]}"/>' for f in t['animation']]
                xml.append('   </animation>')
                xml.append('  </tile>')
        else:
            xml.append(f' <tileset firstgid="{ts["firstgid"]}" name="{ts["name"]}" tilewidth="32" tileheight="32" '
                       f'tilecount="{ts["tilecount"]}" columns="0">')
            xml.append('  <grid orientation="orthogonal" width="1" height="1"/>')
            xml += [f'  <tile id="{t["id"]}"><image width="{t["imagewidth"]}" height="{t["imageheight"]}" '
                    f'source="{t["image"]}"/></tile>' for t in ts['tiles']]
        xml.append(' </tileset>')
    for id_, nombre, datos in ((1, 'suelo', suelo), (2, 'paredes', paredes), (3, 'decoracion', deco)):
        xml.append(f' <layer id="{id_}" name="{nombre}" width="{D.ANCHO}" height="{D.ALTO}">')
        if nombre == 'paredes':
            xml.append('  <properties><property name="colisiona" type="bool" value="true"/></properties>')
        xml.append(f'  <data encoding="csv">\n{csv(datos)}\n</data>')
        xml.append(' </layer>')
    xml.append(' <objectgroup id="4" name="objetos">')
    for o in objs:
        attrs = f'id="{o["id"]}" name="{escape(o["name"])}" type="{o["type"]}" x="{o["x"]}" y="{o["y"]}"'
        if not o.get('point'):
            attrs += f' width="{o["width"]}" height="{o["height"]}"'
        xml.append(f'  <object {attrs}>')
        if o.get('properties'):
            xml.append('   <properties>')
            for p in o['properties']:
                xml.append(f'    <property name="{p["name"]}" type="{p["type"]}" value="{escape(str(p["value"]))}"/>')
            xml.append('   </properties>')
        if o.get('point'):
            xml.append('   <point/>')
        xml.append('  </object>')
    xml.append(' </objectgroup>')
    xml.append('</map>')
    (MAPAS / 'nave.tmx').write_text('\n'.join(xml) + '\n', encoding='utf-8')


def comprobar_escena():
    """Phaser solo pinta la decoración que NaveScene.js ha cargado en preload()."""
    escena = (AQUI.parent.parent / 'src' / 'game' / 'NaveScene.js').read_text(encoding='utf-8')
    faltan = [n for n in DECOR if f"'{n}'" not in escena]
    assert not faltan, f'Añade a DECORACION en NaveScene.js: {faltan}'


if __name__ == '__main__':
    D.comprobar()
    comprobar_escena()
    suelo, paredes, deco = construir()
    objs = objetos()
    escribir_json(suelo, paredes, deco, objs)
    escribir_tmx(suelo, paredes, deco, objs)
    print(f'Mapa generado: {len(objs)} objetos, {len(DECORACION)} piezas de decoración')
