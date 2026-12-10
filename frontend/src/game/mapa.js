
function propiedades(objeto) {
  return (objeto.properties || []).reduce((acc, propiedad) => {
    acc[propiedad.name] = propiedad.value
    return acc
  }, {})
}

function extraerObjetos(map) {
  const capaObjetos = map.getObjectLayer('objetos')
  const objetos = capaObjetos ? capaObjetos.objects : []

  const zonas = []
  const consolas = []
  const intercoms = []
  const puertas = []
  let spawn = null

  for (const objeto of objetos) {
    const props = propiedades(objeto)

    if (objeto.type === 'room') {
      zonas.push({
        id: objeto.name,
        nombre: props.nombre ?? objeto.name,
        x: objeto.x,
        y: objeto.y,
        w: objeto.width,
        h: objeto.height,
      })
    } else if (objeto.type === 'console') {
      consolas.push({
        id: props.consoleId ?? objeto.name,
        roomZone: props.roomZone,
        x: objeto.x,
        y: objeto.y,
      })
    } else if (objeto.type === 'intercom') {
      intercoms.push({
        id: objeto.name,
        roomZone: props.roomZone,
        radio: props.radio ?? 64,
        x: objeto.x,
        y: objeto.y,
      })
    } else if (objeto.type === 'door') {
      puertas.push({
        id: objeto.name,
        orientacion: props.orientacion ?? 'h',
        x: objeto.x,
        y: objeto.y,
        w: objeto.width,
        h: objeto.height,
      })
    } else if (objeto.type === 'spawn') {
      spawn = { x: objeto.x, y: objeto.y }
    }
  }

  return { zonas, consolas, intercoms, puertas, spawn }
}

function pintarDecoracionColeccion(scene, map) {
  const coleccion = map.imageCollections.find((c) => c.name === 'objetos-decor')
  if (!coleccion) return []

  const filas = map.getLayer('decoracion').data
  const imagenes = []

  for (const fila of filas) {
    for (const tile of fila) {
      if (tile.index < 0) continue

      const entrada = coleccion.images.find((imagen) => imagen.gid === tile.index)
      if (!entrada) continue

      const clave = entrada.image
        .split('/')
        .pop()
        .replace(/\.[^.]+$/, '')
      imagenes.push(scene.add.image(tile.pixelX, tile.pixelY, clave).setOrigin(0, 0))
    }
  }

  return imagenes
}

function crearInteractivos(scene, consolas, intercoms) {
  for (const consola of consolas) {
    const sprite = scene.add.sprite(consola.x, consola.y, 'consola', 0).setOrigin(0, 0)
    sprite.setInteractive()
    sprite.setData('tipo', 'consola')
    sprite.setData('consoleId', consola.id)
    sprite.setData('roomZone', consola.roomZone)
    scene.physics?.add.existing(sprite, true)
    consola.sprite = sprite
  }

  for (const intercom of intercoms) {
    const sprite = scene.add.sprite(intercom.x, intercom.y, 'boton-intercom', 0).setOrigin(0, 0)
    sprite.setInteractive()
    sprite.setData('tipo', 'intercom')
    sprite.setData('roomZone', intercom.roomZone)
    scene.physics?.add.existing(sprite, true)
    intercom.sprite = sprite
  }
}

function prepararAnimaciones(scene, map) {
  const tilesetsAnimables = [
    { tileset: 'consola', clave: 'consola-parpadeo' },
    { tileset: 'boton-intercom', clave: 'intercom-parpadeo' },
  ]

  for (const { tileset: nombre, clave } of tilesetsAnimables) {
    if (scene.anims.exists(clave)) continue

    const tileset = map.getTileset(nombre)
    const animacion = tileset?.getTileData(tileset.firstgid)?.animation
    if (!animacion) continue

    scene.anims.create({
      key: clave,
      frames: animacion.map((frame) => ({
        key: nombre,
        frame: frame.tileid,
        duration: frame.duration,
      })),
      repeat: -1,
    })
  }
}

// Nombre de cada sala pintado sobre su pared de arriba (así nunca tapa muebles ni puertas).
// Cada sala ya se distingue por su suelo: ya no hace falta un rectángulo de color encima.
function rotularSalas(scene, zonas) {
  for (const zona of zonas) {
    scene.add
      .text(zona.x + 8, zona.y - 18, zona.nombre.toUpperCase(), {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: '#9badb7',
        letterSpacing: 1,
      })
      .setOrigin(0, 0.5)
      .setAlpha(0.85)
      .setDepth(1)
  }
}

export function crearMapa(scene) {
  const map = scene.make.tilemap({ key: 'nave' })

  // Tileset propio de la nave: espacio, casco, suelos de cada sala y paredes
  const tilesetCasco = map.addTilesetImage('tileset-casco', 'tileset-casco')

  const suelo = map.createLayer('suelo', tilesetCasco, 0, 0)
  const paredes = map.createLayer('paredes', tilesetCasco, 0, 0)
  paredes.setCollisionByExclusion([-1])

  pintarDecoracionColeccion(scene, map)
  prepararAnimaciones(scene, map)

  const { zonas, consolas, intercoms, puertas, spawn } = extraerObjetos(map)
  crearInteractivos(scene, consolas, intercoms)
  rotularSalas(scene, zonas)

  return {
    map,
    capas: { suelo, paredes },
    paredes,
    zonas,
    consolas,
    intercoms,
    puertas,
    spawn,
  }
}

export function zonaEn(zonas, x, y) {
  const zona = zonas.find((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h)
  return zona ? zona.id : null
}
