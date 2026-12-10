# Mapa de la nave · Tiled

![Vista del mapa](../../../../doc/mapa/vista-nave.png)

- **`nave.json`**: mapa en formato Tiled JSON. Es el que carga Phaser (`this.load.tilemapTiledJSON('nave', '/assets/maps/nave.json')`).
- **`nave.tmx`**: el mismo mapa en el formato XML de Tiled, para abrirlo en [Tiled](https://www.mapeditor.org/) y mirarlo. Los tilesets van **embebidos**.
- Los dos ficheros se **generan** con los scripts de `frontend/scripts/mapa/`. No los edites a mano: cambia los scripts y vuelve a generarlos.

## Cómo es la nave

El **Reactor** está en el centro, rodeado por un **pasillo en anillo**. Del anillo salen las demás salas:

| Posición | Sala | Qué hay |
|---|---|---|
| Centro | Reactor | Núcleo de plasma (3×3, no se puede atravesar), tuberías, señales de radiación |
| Popa (izquierda) | Motores | Tres turbinas; fuera del casco, las toberas con la llama |
| Proa (derecha) | Puente | Ventanales al espacio, puestos de mando y asientos. **Aquí empieza todo el mundo** |
| Arriba | Comunicaciones | Radar, antenas e intercom |
| Arriba | Soporte vital | Tanques de O₂, ventilación e hidroponía |
| Abajo | Enfermería | Camillas, monitores y botiquines |
| Abajo | Bodega | Cajas y cápsula de escape (no es una zona: cuenta como pasillo) |

Fuera de las paredes hay un casco con franja roja, luces de navegación y estrellas.

## Cambiar el mapa

Desde `frontend/`:

```bash
python3 scripts/mapa/generar_sprites.py   # solo si cambias algún dibujo
python3 scripts/mapa/generar_mapa.py      # nave.json + nave.tmx
cd ../backend && node scripts/exportar-zonas.mjs   # zonas, consolas y spawn al servidor
```

- **`distribucion.py`**: las salas, el anillo y las puertas como rectángulos de tiles, junto con las consolas, los intercoms y el spawn. Las paredes se calculan solas. `python3 distribucion.py` dibuja el plano en ASCII.
- **`generar_mapa.py`**: suelos, casco, paredes (autotile) y la lista `DECORACION` con la posición de cada mueble. Antes de escribir comprueba que:
  - desde el spawn se llega a todas las salas, consolas e intercoms;
  - ningún mueble deja celdas encerradas;
  - `NaveScene.js` carga todas las imágenes de decoración.
- **`generar_sprites.py`**: dibuja los tiles y los objetos nuevos (pixel art a 16 px, escalado ×2).

Necesitan Python 3 con Pillow (`pip install pillow`).

## Capas

| Capa | Tipo | Contenido |
|---|---|---|
| `suelo` | tile layer | espacio, casco y suelo de cada sala (tileset `tileset-casco`) |
| `paredes` | tile layer | paredes con autotile y el tile invisible `bloqueo` bajo los muebles grandes. En Phaser colisiona cualquier tile no vacío (`setCollisionByExclusion([-1])`) |
| `decoracion` | tile layer | muebles y máquinas (colección `objetos-decor`). Phaser los pinta con la **esquina de arriba a la izquierda** en la celda |
| `objetos` | object layer | zonas (`type=room` / `intercom`), consolas (`type=console`), puertas (`type=door`, propiedad `orientacion` `h`/`v`) y el `spawn` |

## IDs (no cambiarlos: los usan el servidor, las averías y el HUD)

- **Salas:** `reactor`, `puente`, `soporte-vital`, `motores`, `comunicaciones`, `enfermeria`.
- **Consolas (una por sala):** `consola-reactor`, `consola-puente`, `consola-soporte-vital`, `consola-motores`, `consola-comunicaciones`, `consola-enfermeria`.
- **Intercoms:** `intercom-puente` e `intercom-comunicaciones` (forman una sola llamada, ver `doc/protocol.md` §3.3).

## Tamaño

40×25 tiles de 32 px, es decir **1280×800 px** (8:5). Spawn en el puente: tile (32, 13), píxel (1040, 432).

## Puertas automáticas

Cada hueco de `PUERTAS` en `distribucion.py` se convierte en un objeto `door`. En el juego, `src/game/Puertas.js`:

- pinta la puerta con `puerta-h.png` (2×1 tiles) o `puerta-v.png` (1×3 tiles), 6 fotogramas de cerrada a abierta;
- la abre cuando **cualquier** astronauta (tú o los demás) está a menos de 48 px del hueco, y la cierra cuando se van;
- luz de estado: roja cerrada, ámbar moviéndose, verde abierta;
- con «reducir movimiento» salta directamente a abierta o cerrada, sin animación.

Las puertas son solo visuales: no bloquean el paso (las colisiones siguen siendo las de la capa `paredes`).

## Decoración: dónde va cada cosa

- Lo que cuelga de la pared (extintores, señales, paneles, botiquines, rejillas, ventanales) va en una **celda de pared**, normalmente la pared de arriba de la sala, que es la que se ve de frente (`DE_PARED` en `generar_mapa.py`).
- El resto de muebles va en el suelo; los grandes (`SOLIDOS`) bloquean el paso.
- El generador comprueba que nada tapa una puerta, el nombre de una sala ni otro objeto, y que se llega a todas las salas y consolas.

## Nota para moverse por las puertas

La caja de colisión del astronauta está en los pies (16×12 px, 20 px por debajo de la parte de arriba del sprite). Las puertas laterales miden 3 tiles de alto (2 en Motores–anillo), y la fila de abajo de una puerta solo se puede usar si los pies caben enteros.
