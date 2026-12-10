"""Distribución de la nave de Alerta Roja (40×25 tiles de 32 px = 1280×800).

Idea: el REACTOR en el centro, rodeado por un PASILLO EN ANILLO. Del anillo salen
las demás salas: MOTORES en la popa (izquierda), PUENTE en la proa (derecha),
COMUNICACIONES y SOPORTE VITAL arriba, ENFERMERÍA y BODEGA abajo.

    · ✦        ┌────────┬────────┐          ✦   ·
               │ COMUNIC│SOPORTE │
     ┌──────┐  ├──┤▓▓├──┴──┤▓▓├──┤  ┌──────┐
  ≋≋ │      │  │  ═══ anillo ═══ │  │      │ ◣
  ≋≋ │MOTOR ▓▓▓▓ ┌──┤▓▓├──┐ ▓▓▓▓ │PUENTE│ ▶
  ≋≋ │      │  │ │REACTOR │ │    │  │      │ ◤
     └──────┘  │  ══════════════ │  └──────┘
               ├──┤▓▓├──┬──┤▓▓├──┤
               │ENFERM. │ BODEGA │
               └────────┴────────┘

Todo se describe con rectángulos de tiles (columna, fila, ancho, alto).
Las paredes se calculan solas: cualquier celda vecina de una celda transitable.
"""

ANCHO, ALTO = 40, 25
TILE = 32

# Interior transitable de cada sala: (x, y, ancho, alto) en tiles.
# El id es el que usan el servidor, las averías y el HUD: NO cambiarlos.
SALAS = {
    'reactor':        {'nombre': 'Reactor',        'rect': (15, 10, 10, 5), 'suelo': 'reactor'},
    'motores':        {'nombre': 'Motores',        'rect': (3, 7, 7, 11),   'suelo': 'motores'},
    'puente':         {'nombre': 'Puente',         'rect': (29, 7, 7, 11),  'suelo': 'puente'},
    'comunicaciones': {'nombre': 'Comunicaciones', 'rect': (12, 2, 8, 4),   'suelo': 'comunicaciones'},
    'soporte-vital':  {'nombre': 'Soporte vital',  'rect': (21, 2, 7, 4),   'suelo': 'soporte'},
    'enfermeria':     {'nombre': 'Enfermería',     'rect': (12, 19, 8, 4),  'suelo': 'enfermeria'},
}

# Bodega: sala sin zona (solo decoración y cajas)
BODEGA = {'rect': (21, 19, 7, 4), 'suelo': 'bodega'}

# Pasillo en anillo alrededor del reactor (2 tiles de ancho)
ANILLO = [
    (12, 7, 16, 2),   # tramo de arriba
    (12, 16, 16, 2),  # tramo de abajo
    (12, 7, 2, 11),   # tramo izquierdo
    (26, 7, 2, 11),   # tramo derecho
]

# Puertas: celdas que se abren en las paredes para unir sala y pasillo
PUERTAS = [
    (19, 9, 2, 1), (19, 15, 2, 1),          # reactor: arriba y abajo
    (10, 11, 2, 3),                         # motores ↔ anillo (mamparo doble)
    (28, 11, 1, 3),                         # anillo ↔ puente
    (15, 6, 2, 1), (23, 6, 2, 1),           # comunicaciones y soporte vital
    (15, 18, 2, 1), (23, 18, 2, 1),         # enfermería y bodega
]

# Objetos interactivos (en tiles). Los ids de consola existen ya en el servidor.
CONSOLAS = {
    'consola-reactor':        ('reactor', 22, 10),
    'consola-motores':        ('motores', 4, 7),
    'consola-puente':         ('puente', 34, 7),
    'consola-comunicaciones': ('comunicaciones', 18, 2),
    'consola-soporte-vital':  ('soporte-vital', 26, 2),
    'consola-enfermeria':     ('enfermeria', 18, 19),
}
INTERCOMS = {
    'intercom-puente':         ('puente', 29, 16),
    'intercom-comunicaciones': ('comunicaciones', 12, 2),
}

# Todos empiezan en el puente, junto a los puestos de mando
SPAWN = (32, 13)


def celdas(rect):
    x, y, w, h = rect
    return {(i, j) for i in range(x, x + w) for j in range(y, y + h)}


def transitables():
    """Conjunto de celdas por las que se puede andar."""
    t = set()
    for s in SALAS.values():
        t |= celdas(s['rect'])
    t |= celdas(BODEGA['rect'])
    for r in ANILLO + PUERTAS:
        t |= celdas(r)
    return t


def paredes(trans):
    """Celdas de pared: vecinas (8 direcciones) de una transitable que no lo son."""
    p = set()
    for (x, y) in trans:
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                c = (x + dx, y + dy)
                if c not in trans and 0 <= c[0] < ANCHO and 0 <= c[1] < ALTO:
                    p.add(c)
    return p


def comprobar():
    """Falla si alguna sala o consola no se puede alcanzar desde el spawn."""
    from collections import deque
    trans = transitables()
    vistos, cola = {SPAWN}, deque([SPAWN])
    while cola:
        x, y = cola.popleft()
        for c in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if c in trans and c not in vistos:
                vistos.add(c)
                cola.append(c)
    for sid, s in SALAS.items():
        assert celdas(s['rect']) <= vistos, f'No se llega a {sid}'
    for cid, (_, x, y) in {**CONSOLAS, **INTERCOMS}.items():
        assert (x, y) in trans, f'{cid} está dentro de una pared'
    assert all(0 < x < ANCHO - 1 and 0 < y < ALTO - 1 for x, y in trans), 'Sala pegada al borde'
    return len(vistos)


if __name__ == '__main__':
    trans = transitables()
    par = paredes(trans)
    print(f'Celdas alcanzables desde el spawn: {comprobar()}')
    letra = {sid: sid[0].upper() for sid in SALAS}
    letra['soporte-vital'] = 'V'
    for y in range(ALTO):
        fila = ''
        for x in range(ANCHO):
            c = (x, y)
            ch = ' '
            if c in par:
                ch = '#'
            elif c in trans:
                ch = '.'
                for sid, s in SALAS.items():
                    if c in celdas(s['rect']):
                        ch = letra[sid].lower()
                if c in celdas(BODEGA['rect']):
                    ch = 'b'
            for cid, (_, cx, cy) in CONSOLAS.items():
                if c == (cx, cy):
                    ch = 'C'
            for iid, (_, ix, iy) in INTERCOMS.items():
                if c == (ix, iy):
                    ch = 'I'
            if c == SPAWN:
                ch = '@'
            fila += ch
        print(fila)
