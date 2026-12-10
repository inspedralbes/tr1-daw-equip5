"""Dibuja los sprites nuevos de la nave (pixel art propio, CC0).

Se dibuja a 16×16 px por tile y se escala ×2 con vecino más próximo, igual que el
pack de MurphysDad que ya usa el juego, y con su misma paleta de grises.

Salida:
  public/assets/tiles/tileset-casco.png   → espacio, casco, suelos y paredes (8 columnas)
  public/assets/objetos/<nombre>.png      → muebles y máquinas (varios tiles)
  scripts/mapa/sprites.json               → índice de cada tile (lo lee generar_mapa.py)

Uso (desde frontend/):  python3 scripts/mapa/generar_sprites.py
"""
import json
import random
from pathlib import Path
from PIL import Image

AQUI = Path(__file__).resolve().parent
ASSETS = AQUI.parent.parent / 'public' / 'assets'
B = 16  # píxeles por tile al dibujar (luego ×2)

# ---------- Paleta (la del pack + acentos de la interfaz) ----------
K = '#000000'
D0, D1, D2, M, L, LL, W = '#14161a', '#22262c', '#30353c', '#4d5559', '#9badb7', '#afafaf', '#ffffff'
VERDE, VERDE_O = '#41c73a', '#1f6b2a'
CIAN, CIAN_O, CIAN_OO = '#65d9e8', '#2a7f8c', '#163f48'
NARANJA, NARANJA_O = '#ff9a3c', '#9a4a14'
ROJO, ROJO_O = '#e04848', '#6e1f28'
AZUL, AZUL_O = '#4f7fc4', '#1f3459'
AMARILLO = '#ffcf4d'
MARRON, MARRON_O = '#7a5233', '#43301f'
BLANCO_S = '#dfe7ee'
ESPACIO = '#070b12'


def rgb(c):
    c = c.lstrip('#')
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


def mezcla(a, b, t):
    a, b = rgb(a), rgb(b)
    return '#%02x%02x%02x' % tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


class Lienzo:
    """Lienzo pequeño (en píxeles de 16 px por tile) con utilidades de dibujo."""

    def __init__(self, w, h, fondo=None):
        self.w, self.h = w, h
        self.im = Image.new('RGBA', (w, h), rgb(fondo) if fondo else (0, 0, 0, 0))

    def p(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.im.putpixel((x, y), rgb(c))

    def rect(self, x, y, w, h, c):
        for i in range(x, x + w):
            for j in range(y, y + h):
                self.p(i, j, c)

    def marco(self, x, y, w, h, c):
        for i in range(x, x + w):
            self.p(i, y, c)
            self.p(i, y + h - 1, c)
        for j in range(y, y + h):
            self.p(x, j, c)
            self.p(x + w - 1, j, c)

    def caja(self, x, y, w, h, relleno, luz=None, sombra=None, borde=K):
        """Caja con contorno negro, brillo arriba-izquierda y sombra abajo-derecha."""
        self.rect(x, y, w, h, relleno)
        if luz:
            self.rect(x + 1, y + 1, w - 2, 1, luz)
            self.rect(x + 1, y + 1, 1, h - 2, luz)
        if sombra:
            self.rect(x + 1, y + h - 2, w - 2, 1, sombra)
            self.rect(x + w - 2, y + 1, 1, h - 2, sombra)
        self.marco(x, y, w, h, borde)

    def circulo(self, cx, cy, r, c, solo_borde=False):
        for i in range(int(cx - r - 1), int(cx + r + 2)):
            for j in range(int(cy - r - 1), int(cy + r + 2)):
                d = ((i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2) ** 0.5
                if (abs(d - r) < 0.6) if solo_borde else (d <= r):
                    self.p(i, j, c)

    def x2(self):
        return self.im.resize((self.w * 2, self.h * 2), Image.NEAREST)


# =====================================================================
# TILES (16×16)
# =====================================================================
def t_espacio(semilla, estrellas, nebulosa=None):
    rnd = random.Random(semilla)
    c = Lienzo(B, B, ESPACIO)
    if nebulosa:
        for _ in range(26):
            x, y = rnd.randrange(B), rnd.randrange(B)
            c.p(x, y, nebulosa)
    for _ in range(estrellas):
        x, y = rnd.randrange(1, B - 1), rnd.randrange(1, B - 1)
        c.p(x, y, rnd.choice([L, M, CIAN_O, W]))
    return c


def t_estrella_grande():
    c = t_espacio(7, 1)
    for d in (-1, 1):
        c.p(8 + d, 8, L)
        c.p(8, 8 + d, L)
    c.p(8, 8, W)
    return c


def t_casco(variante=0):
    """Plancha del casco exterior: gris azulado con juntas y remaches."""
    c = Lienzo(B, B, M)
    c.rect(0, 0, B, 1, L)  # brillo
    c.rect(0, 15, B, 1, D2)
    c.rect(0, 0, 1, B, L)
    c.rect(15, 0, 1, B, D2)
    if variante == 0:
        c.rect(0, 7, B, 1, D2)
        c.rect(0, 8, B, 1, LL)
        for x in (3, 12):
            c.p(x, 3, D1)
            c.p(x, 12, D1)
    else:
        c.rect(7, 0, 1, B, D2)
        c.rect(8, 0, 1, B, LL)
        for y in (3, 12):
            c.p(3, y, D1)
            c.p(12, y, D1)
    return c


def t_casco_franja():
    """Casco con franja de color de la nave (rojo Alerta Roja)."""
    c = t_casco(0)
    c.rect(0, 5, B, 6, ROJO_O)
    c.rect(0, 6, B, 4, ROJO)
    c.rect(0, 6, B, 1, mezcla(ROJO, W, 0.35))
    return c


def t_tobera():
    """Boca del motor (mira a la izquierda) con brillo cian."""
    c = Lienzo(B, B)
    c.caja(4, 0, 12, B, D2, M, D1)
    c.rect(0, 2, 5, 12, K)
    c.rect(1, 3, 4, 10, CIAN_OO)
    c.rect(2, 4, 3, 8, CIAN_O)
    c.rect(3, 5, 2, 6, CIAN)
    for y in (2, 13):
        c.p(9, y, L)
    return c


def t_llama(fase):
    c = Lienzo(B, B)
    largo = 14 if fase == 0 else 11
    for i in range(largo):
        t = i / largo
        alto = max(1, int(5 * (1 - t)))
        col = W if t < 0.15 else CIAN if t < 0.5 else CIAN_O
        c.rect(B - 1 - i, 8 - alto, 1, alto * 2, col)
    return c


def t_luz(color):
    c = t_casco(1)
    c.circulo(8, 8, 3, K)
    c.circulo(8, 8, 2, color)
    c.p(7, 7, W)
    return c


# ---------- Suelos ----------
SUELOS = {
    #              base        juntas      detalle
    'pasillo':    ('#262b33', '#1a1e24', '#3a414c'),
    'reactor':    ('#2a2520', '#1c1814', NARANJA_O),
    'motores':    ('#24282e', '#17191d', '#3d434c'),
    'puente':     ('#1f2a3a', '#141c28', AZUL_O),
    'comunicaciones': ('#1c2c30', '#121e21', CIAN_OO),
    'soporte':    ('#1f2b22', '#141c16', VERDE_O),
    'enfermeria': ('#3a434c', '#2a3138', '#55606b'),
    'bodega':     ('#2b2620', '#1d1915', MARRON_O),
}


def t_suelo(tipo, variante):
    base, junta, det = SUELOS[tipo]
    c = Lienzo(B, B, base)
    c.rect(0, 15, B, 1, junta)
    c.rect(15, 0, 1, B, junta)
    c.rect(0, 0, B, 1, mezcla(base, W, 0.06))
    c.rect(0, 0, 1, B, mezcla(base, W, 0.06))
    if tipo == 'pasillo':
        if variante == 1:  # línea guía del anillo
            c.rect(0, 7, B, 2, '#2f3540')
            for x in range(1, B, 4):
                c.rect(x, 7, 2, 2, mezcla(CIAN_O, base, 0.35))
        else:
            c.p(2, 2, det)
            c.p(13, 13, det)
    elif tipo == 'reactor':  # rejilla de peligro
        for i in range(0, B, 4):
            c.rect(i, 3, 1, 10, junta)
        if variante == 1:
            for i in range(B):
                if (i // 2) % 2 == 0:
                    c.p(i, 1, NARANJA_O)
                    c.p(i, 14, NARANJA_O)
    elif tipo == 'motores':  # chapa de lágrima
        for y in range(2, B - 1, 4):
            for x in range(2 + (y // 4 % 2) * 2, B - 1, 4):
                c.p(x, y, det)
                c.p(x + 1, y + 1, junta)
    elif tipo == 'puente':  # moqueta con paneles
        c.marco(2, 2, 12, 12, mezcla(base, det, 0.6))
        if variante == 1:
            c.rect(6, 6, 4, 4, mezcla(base, det, 0.4))
    elif tipo == 'comunicaciones':  # suelo técnico con cableado
        c.rect(0, 5, B, 1, junta)
        c.rect(0, 10, B, 1, junta)
        if variante == 1:
            c.rect(0, 7, B, 2, det)
            c.rect(0, 7, B, 1, mezcla(det, CIAN, 0.3))
    elif tipo == 'soporte':  # rejilla verde
        for x in range(2, B - 1, 3):
            c.rect(x, 2, 1, 12, junta)
        if variante == 1:
            c.rect(4, 6, 8, 4, mezcla(base, VERDE_O, 0.5))
    elif tipo == 'enfermeria':  # baldosa clara
        c.rect(0, 7, B, 1, junta)
        c.rect(7, 0, 1, B, junta)
        if variante == 1:
            c.rect(6, 3, 3, 9, mezcla(base, ROJO, 0.25))
            c.rect(3, 6, 9, 3, mezcla(base, ROJO, 0.25))
    elif tipo == 'bodega':  # madera/chapa gastada
        for y in (4, 9, 13):
            c.rect(0, y, B, 1, junta)
        if variante == 1:
            c.p(5, 6, det)
            c.p(11, 11, det)
    return c


def t_umbral():
    """Suelo de las puertas: franjas amarillas y negras."""
    c = Lienzo(B, B, D1)
    for x in range(B):
        for y in range(B):
            if ((x + y) // 3) % 2 == 0:
                c.p(x, y, '#c9a02e')
    c.rect(0, 0, B, 1, K)
    c.rect(0, 15, B, 1, K)
    return c


# ---------- Paredes (autotile de 16 variantes) ----------
def t_pared(n, e, s, o):
    """n, e, s, o: True si la vecina en esa dirección también es pared.

    Vista cenital con un poco de perspectiva: la parte de arriba del muro es oscura,
    con borde claro donde acaba; si debajo hay suelo se ve la cara frontal.
    """
    c = Lienzo(B, B, D0)
    # textura del techo del muro
    for x in range(1, B, 5):
        c.p(x, 4, D1)
        c.p(x + 2, 11, D1)
    # bordes donde la pared termina
    if not n:
        c.rect(0, 0, B, 1, K)
        c.rect(0, 1, B, 1, L)
    if not o:
        c.rect(0, 0, 1, B, K)
        c.rect(1, 0, 1, B, L)
    if not e:
        c.rect(15, 0, 1, B, K)
        c.rect(14, 0, 1, B, M)
    if not s:
        # cara frontal del muro (la que ve el jugador)
        c.rect(0, 9, B, 7, D2)
        c.rect(0, 9, B, 1, L)
        c.rect(0, 10, B, 1, M)
        c.rect(0, 15, B, 1, K)
        for x in (3, 12):
            c.p(x, 12, M)
            c.p(x, 13, D1)
        if not o:
            c.rect(0, 9, 1, 7, K)
        if not e:
            c.rect(15, 9, 1, 7, K)
    return c


def t_vacio():
    return Lienzo(B, B)


# =====================================================================
# OBJETOS (varios tiles)
# =====================================================================
def o_nucleo_reactor():
    """Núcleo del reactor: 3×3 tiles, anillos metálicos y plasma naranja."""
    c = Lienzo(48, 48)
    c.circulo(24, 24, 22, K)
    c.circulo(24, 24, 21, D2)
    c.circulo(24, 24, 19, M)
    c.circulo(24, 24, 17, D1)
    c.circulo(24, 24, 13, K)
    c.circulo(24, 24, 12, NARANJA_O)
    c.circulo(24, 24, 9, NARANJA)
    c.circulo(24, 24, 5, AMARILLO)
    c.circulo(24, 24, 2, W)
    for ang in range(0, 360, 45):
        import math
        x = 24 + round(math.cos(math.radians(ang)) * 19)
        y = 24 + round(math.sin(math.radians(ang)) * 19)
        c.rect(x - 1, y - 1, 2, 2, L)
    c.circulo(24, 24, 15, NARANJA_O, solo_borde=True)
    return c


def o_turbina():
    """Bloque de motor 2×2 con ventilador."""
    c = Lienzo(32, 32)
    c.caja(0, 2, 32, 28, D2, M, D1)
    c.circulo(16, 16, 11, K)
    c.circulo(16, 16, 10, D1)
    for i in range(-9, 10):
        c.p(16 + i, 16, M)
        c.p(16, 16 + i, M)
        c.p(16 + i * 7 // 10, 16 + i * 7 // 10, D2)
        c.p(16 + i * 7 // 10, 16 - i * 7 // 10, D2)
    c.circulo(16, 16, 3, L)
    c.circulo(16, 16, 1, W)
    for x in (3, 28):
        c.rect(x, 5, 1, 1, L)
        c.rect(x, 26, 1, 1, L)
    c.rect(4, 28, 6, 1, CIAN)
    return c


def o_tuberias():
    """Tuberías horizontales 3×1."""
    c = Lienzo(48, 16)
    for y, col in ((3, M), (9, D2)):
        c.rect(0, y, 48, 4, col)
        c.rect(0, y, 48, 1, L if col == M else M)
        c.rect(0, y + 3, 48, 1, D1)
    for x in (10, 30):
        c.caja(x, 1, 4, 14, D2, M, D1)
    c.rect(20, 4, 3, 2, VERDE)
    return c


def o_asiento():
    """Asiento de piloto mirando a la derecha (a los ventanales)."""
    c = Lienzo(B, B)
    c.caja(2, 3, 9, 10, AZUL_O, AZUL, K)
    c.caja(10, 4, 4, 8, D2, M, D1)
    c.rect(4, 13, 5, 2, M)
    c.rect(5, 15, 3, 1, K)
    return c


def o_mando():
    """Puesto de mando 1×2 (vertical) con pantallas cian."""
    c = Lienzo(16, 32)
    c.caja(1, 0, 14, 32, D2, M, D1)
    for y in (3, 13, 23):
        c.caja(3, y, 10, 7, K)
        c.rect(4, y + 1, 8, 5, CIAN_OO)
        c.rect(5, y + 2, 4, 1, CIAN)
        c.rect(5, y + 4, 6, 1, CIAN_O)
    c.p(12, 11, VERDE)
    c.p(12, 21, AMARILLO)
    return c


def o_ventanal():
    """Ventanal del puente (va encima de la pared de proa)."""
    c = Lienzo(B, B)
    c.rect(0, 0, B, B, D2)
    c.caja(2, 1, 12, 14, '#0b1830', K)
    c.rect(3, 2, 10, 12, '#0e2140')
    c.p(5, 4, W)
    c.p(10, 9, L)
    c.p(7, 12, CIAN_O)
    c.rect(3, 2, 3, 1, mezcla('#0e2140', W, 0.4))
    c.rect(3, 2, 1, 3, mezcla('#0e2140', W, 0.4))
    return c


def o_radar():
    """Pantalla de radar 2×1 (comunicaciones)."""
    c = Lienzo(32, 16)
    c.caja(0, 0, 32, 16, D2, M, D1)
    c.caja(2, 2, 13, 12, K)
    c.circulo(8, 8, 5, VERDE_O, solo_borde=True)
    c.circulo(8, 8, 2, VERDE_O, solo_borde=True)
    for i in range(5):
        c.p(8 + i, 8 - i, VERDE)
    c.p(10, 6, W)
    c.caja(17, 2, 13, 12, K)
    for i, h in enumerate((3, 6, 4, 8, 5, 7, 2, 6, 9, 4, 6)):
        c.rect(18 + i, 13 - h, 1, h, CIAN_O if i % 2 else CIAN)
    return c


def o_antena():
    """Antena parabólica pequeña."""
    c = Lienzo(B, B)
    c.circulo(8, 6, 5, K)
    c.circulo(8, 6, 4, LL)
    c.circulo(8, 6, 2, M)
    c.p(8, 6, ROJO)
    c.rect(7, 10, 2, 4, M)
    c.caja(4, 13, 8, 3, D2, M, D1)
    return c


def o_cama():
    """Camilla médica 1×2 con sábana y monitor."""
    c = Lienzo(16, 32)
    c.caja(1, 2, 14, 28, M, L, D2)
    c.caja(2, 3, 12, 6, BLANCO_S, W, LL)  # almohada
    c.caja(2, 10, 12, 18, '#7fb3c9', '#a8d2e2', '#4f89a3')  # sábana
    c.rect(2, 10, 12, 2, '#a8d2e2')
    c.rect(3, 30, 2, 2, K)
    c.rect(11, 30, 2, 2, K)
    return c


def o_monitor():
    c = Lienzo(B, B)
    c.rect(7, 10, 2, 5, M)
    c.caja(3, 14, 10, 2, D2)
    c.caja(1, 1, 14, 10, D2, M, D1)
    c.rect(2, 2, 12, 8, K)
    pts = [6, 6, 6, 5, 2, 8, 6, 6, 4, 6, 6, 6]
    for i, y in enumerate(pts):
        c.p(2 + i, y, VERDE)
    return c


def o_botiquin():
    c = Lienzo(B, B)
    c.caja(2, 3, 12, 11, BLANCO_S, W, LL)
    c.rect(7, 5, 2, 7, ROJO)
    c.rect(5, 7, 6, 3, ROJO)
    c.rect(6, 1, 4, 3, M)
    return c


def o_tanques():
    """Dos tanques de oxígeno 1×2."""
    c = Lienzo(16, 32)
    for x in (0, 8):
        c.caja(x, 3, 8, 27, '#d8dde3', W, '#8e99a5')
        c.rect(x + 1, 10, 6, 3, AZUL)
        c.rect(x + 2, 0, 4, 4, M)
        c.rect(x + 3, 0, 2, 1, L)
    c.rect(0, 30, 16, 2, D2)
    return c


def o_planta():
    """Bandeja hidropónica con plantas."""
    c = Lienzo(B, B)
    c.caja(1, 9, 14, 6, D2, M, D1)
    c.rect(2, 10, 12, 2, VERDE_O)
    for x, h in ((3, 6), (6, 8), (9, 5), (12, 7)):
        c.rect(x, 10 - h, 1, h, VERDE_O)
        c.p(x - 1, 10 - h + 1, VERDE)
        c.p(x + 1, 10 - h + 2, VERDE)
        c.p(x, 10 - h, VERDE)
    c.rect(2, 13, 12, 1, CIAN_O)
    return c


def o_caja(color=MARRON, oscuro=MARRON_O):
    c = Lienzo(B, B)
    c.caja(1, 2, 14, 13, color, mezcla(color, W, 0.25), oscuro)
    c.rect(1, 7, 14, 1, oscuro)
    for i in range(3, 13):
        c.p(i, 3 + (i - 3), oscuro)
    c.rect(6, 9, 4, 2, AMARILLO)
    return c


def o_cajas_apiladas():
    c = Lienzo(32, 32)
    c.im.alpha_composite(o_caja('#5b6e7f', '#33404c').im, (0, 14))
    c.im.alpha_composite(o_caja().im, (14, 16))
    c.im.alpha_composite(o_caja().im, (6, 1))
    return c


def o_capsula():
    """Cápsula de escape (bodega)."""
    c = Lienzo(32, 16)
    c.caja(0, 1, 32, 14, LL, W, M)
    c.caja(22, 3, 8, 10, '#0e2140', K)
    c.rect(23, 4, 2, 2, L)
    c.rect(2, 6, 18, 4, ROJO)
    c.rect(2, 6, 18, 1, mezcla(ROJO, W, 0.3))
    return c


def o_luz_suelo():
    """Baliza de suelo cian (marca el anillo)."""
    c = Lienzo(B, B)
    c.circulo(8, 8, 3, K)
    c.circulo(8, 8, 2, CIAN_O)
    c.p(8, 8, CIAN)
    c.p(7, 7, W)
    return c


# ---------- Puertas (#mapa): hojas que se separan, 6 fotogramas ----------
FOTOGRAMAS_PUERTA = 6


def puerta_horizontal(fotograma, ancho=32, alto=16):
    """Puerta de 2 tiles en una pared horizontal: dos hojas que se abren hacia los lados.

    fotograma 0 = cerrada … 5 = abierta (las hojas se esconden en el marco).
    """
    c = Lienzo(ancho, alto)
    hueco = ancho - 4  # entre los dos marcos
    mitad = hueco // 2
    desplaza = round(fotograma * (mitad + 1) / (FOTOGRAMAS_PUERTA - 1))

    # Hojas: la izquierda se va a la izquierda y la derecha a la derecha
    for lado in (-1, 1):
        for i in range(mitad):
            # columna de la hoja (0 = borde que toca la otra hoja)
            if lado < 0:
                x = 2 + mitad - 1 - i - desplaza
            else:
                x = 2 + mitad + i + desplaza
            if x < 2 or x >= ancho - 2:
                continue  # escondida dentro del marco
            col = M
            if i < 3:  # franja de peligro en el borde central
                col = AMARILLO if ((i + 0) % 2 == 0) else K
            elif i == mitad - 1:
                col = D2
            for y in range(2, alto - 1):
                cc = col
                if i < 3 and (y // 2) % 2 == 1:
                    cc = K if col == AMARILLO else AMARILLO
                c.p(x, y, cc)
            c.p(x, 2, L if i >= 3 else c.im.getpixel((x, 2))[:3] and col)
            c.p(x, alto - 2, D1)
        # ventanita de cada hoja
    for lado in (-1, 1):
        cx = 2 + mitad + lado * (mitad // 2 + desplaza) - (1 if lado < 0 else 0)
        if 3 <= cx < ancho - 4:
            c.rect(cx - 1, 5, 3, 3, K)
            c.p(cx, 6, CIAN_O)

    # Marco: jambas a los lados y travesaño arriba con la luz de estado
    for x in (0, ancho - 2):
        c.rect(x, 0, 2, alto, D2)
        c.rect(x, 0, 1, alto, L)
    c.rect(0, 0, ancho, 2, D1)
    c.rect(0, 0, ancho, 1, K)
    luz = ROJO if fotograma == 0 else VERDE if fotograma == FOTOGRAMAS_PUERTA - 1 else AMARILLO
    c.rect(ancho // 2 - 2, 0, 4, 2, luz)
    return c


def hoja_puertas():
    """Devuelve las dos hojas de sprites: horizontal (2×1 tiles) y vertical (1×3 tiles)."""
    h = Image.new('RGBA', (64 * FOTOGRAMAS_PUERTA, 32), (0, 0, 0, 0))
    v = Image.new('RGBA', (32 * FOTOGRAMAS_PUERTA, 96), (0, 0, 0, 0))
    for f in range(FOTOGRAMAS_PUERTA):
        h.alpha_composite(puerta_horizontal(f).x2(), (f * 64, 0))
        # la vertical es la misma puerta, más larga y girada 90º
        vert = puerta_horizontal(f, ancho=48, alto=16).x2().rotate(90, expand=True)
        v.alpha_composite(vert, (f * 32, 0))
    return h, v


# =====================================================================
def main():
    tiles = {}
    lista = []

    def add(nombre, lienzo):
        tiles[nombre] = len(lista)
        lista.append(lienzo)

    # Espacio
    add('vacio', t_vacio())
    add('espacio-0', t_espacio(1, 0))
    add('espacio-1', t_espacio(2, 2))
    add('espacio-2', t_espacio(3, 3))
    add('espacio-3', t_espacio(4, 1, '#0d1222'))
    add('espacio-4', t_espacio(5, 2, '#140f22'))
    add('espacio-estrella', t_estrella_grande())
    add('casco-luz-roja', t_luz(ROJO))
    # Casco y motor
    add('casco-0', t_casco(0))
    add('casco-1', t_casco(1))
    add('casco-franja', t_casco_franja())
    add('tobera', t_tobera())
    add('llama-0', t_llama(0))
    add('llama-1', t_llama(1))
    add('casco-luz-verde', t_luz(VERDE))
    add('umbral', t_umbral())
    # Suelos (2 variantes cada uno)
    for tipo in SUELOS:
        for v in (0, 1):
            add(f'suelo-{tipo}-{v}', t_suelo(tipo, v))
    # Paredes: 16 variantes, índice = N*8 + E*4 + S*2 + O*1
    for mascara in range(16):
        n, e, s, o = bool(mascara & 8), bool(mascara & 4), bool(mascara & 2), bool(mascara & 1)
        add(f'pared-{mascara}', t_pared(n, e, s, o))
    add('bloqueo', t_vacio())  # invisible: solo para que colisionen los muebles grandes

    columnas = 8
    filas = (len(lista) + columnas - 1) // columnas
    hoja = Image.new('RGBA', (columnas * 32, filas * 32), (0, 0, 0, 0))
    for i, t in enumerate(lista):
        hoja.alpha_composite(t.x2(), ((i % columnas) * 32, (i // columnas) * 32))
    hoja.save(ASSETS / 'tiles' / 'tileset-casco.png')

    objetos = {
        'nucleo-reactor': o_nucleo_reactor(),
        'turbina': o_turbina(),
        'tuberias': o_tuberias(),
        'asiento-piloto': o_asiento(),
        'puesto-mando': o_mando(),
        'ventanal': o_ventanal(),
        'radar': o_radar(),
        'antena': o_antena(),
        'camilla': o_cama(),
        'monitor-medico': o_monitor(),
        'botiquin': o_botiquin(),
        'tanques-oxigeno': o_tanques(),
        'hidroponia': o_planta(),
        'caja': o_caja(),
        'cajas-apiladas': o_cajas_apiladas(),
        'capsula-escape': o_capsula(),
        'baliza': o_luz_suelo(),
    }
    tamanos = {}
    for nombre, lienzo in objetos.items():
        im = lienzo.x2()
        im.save(ASSETS / 'objetos' / f'{nombre}.png')
        tamanos[nombre] = im.size

    h, v = hoja_puertas()
    h.save(ASSETS / 'objetos' / 'puerta-h.png')
    v.save(ASSETS / 'objetos' / 'puerta-v.png')

    (AQUI / 'sprites.json').write_text(
        json.dumps({'columnas': columnas, 'total': len(lista), 'tiles': tiles, 'objetos': tamanos,
                    'puertas': {'fotogramas': FOTOGRAMAS_PUERTA, 'h': [64, 32], 'v': [32, 96]}}, indent=1)
    )
    print(f'{len(lista)} tiles en tileset-casco.png y {len(objetos)} objetos')


if __name__ == '__main__':
    main()
