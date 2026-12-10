import Phaser from 'phaser'

import { bus } from './bus'
import { crearMapa } from './mapa'

import AvataresRemotos from './AvataresRemotos'
import JugadorLocal from './JugadorLocal'
import Puertas from './Puertas'

// #153: respeta la preferencia del sistema «reducir movimiento»
const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Imágenes de decoración que usa el mapa (frontend/scripts/mapa/generar_mapa.py)
const DECORACION = [
  'servidor', 'rack', 'rejilla-ventilacion', 'franja-peligro', 'extintor', 'senal-radiacion',
  'senal-peligro', 'panel-energia', 'nucleo-reactor', 'turbina', 'tuberias', 'asiento-piloto',
  'puesto-mando', 'ventanal', 'radar', 'antena', 'camilla', 'monitor-medico', 'botiquin',
  'tanques-oxigeno', 'hidroponia', 'caja', 'cajas-apiladas', 'capsula-escape', 'baliza',
]

const RADIO_INTERACCION = 56 // px: a esta distancia de una consola aparece [E]

export default class NaveScene extends Phaser.Scene {
  constructor() {
    super('Nave')
  }

  preload() {
    this.load.tilemapTiledJSON('nave', '/assets/maps/nave.json')

    this.load.image('tileset-casco', '/assets/tiles/tileset-casco.png')
    this.load.spritesheet('consola', '/assets/objetos/consola.png', {
      frameWidth: 32,
      frameHeight: 32,
    })
    this.load.spritesheet('boton-intercom', '/assets/objetos/boton-intercom.png', {
      frameWidth: 32,
      frameHeight: 32,
    })

    this.load.spritesheet('astronauta', '/assets/personajes/astronauta.png', {
      frameWidth: 32,
      frameHeight: 32,
    })

    // Puertas automáticas: 6 fotogramas de cerrada a abierta
    this.load.spritesheet('puerta-h', '/assets/objetos/puerta-h.png', {
      frameWidth: 64,
      frameHeight: 32,
    })
    this.load.spritesheet('puerta-v', '/assets/objetos/puerta-v.png', {
      frameWidth: 32,
      frameHeight: 96,
    })

    // Decoración del mapa (capa «decoracion»): la clave es el nombre del fichero
    for (const nombre of DECORACION) {
      this.load.image(nombre, `/assets/objetos/${nombre}.png`)
    }
  }

  create() {
    // Ahora también recogemos paredes, spawn y map (crearMapa ya los devolvía)
    const { zonas, consolas, intercoms, puertas, paredes, spawn, map } = crearMapa(this)
    this.puertas = new Puertas(this, puertas)

    const elementos = [
      ...zonas.map((zona) => ({ tipo: 'Zona', nombre: zona.nombre, jugadores: 0 })),
      ...consolas.map((consola) => ({ tipo: 'Consola', nombre: consola.id })),
      ...intercoms.map((intercom) => ({ tipo: 'Intercom', nombre: intercom.id })),
    ]

    bus.emit('mapa:elementos', elementos)

    this.remotos = new AvataresRemotos(this)

    // ---------- #58: mi astronauta ----------
    // Si el mapa no tuviera spawn, aparecería en el centro
    const inicio = spawn ?? { x: map.widthInPixels / 2, y: map.heightInPixels / 2 }
    this.jugador = new JugadorLocal(this, { x: inicio.x, y: inicio.y, paredes })

    // ---------- #59: cámara que sigue al jugador ----------
    const ancho = map.widthInPixels // 1280
    const alto = map.heightInPixels // 800

    // El mundo de la física mide lo mismo que el mapa
    this.physics.world.setBounds(0, 0, ancho, alto)

    const camara = this.cameras.main
    camara.setBounds(0, 0, ancho, alto) // no enseña nada fuera del mapa
    camara.setZoom(2) // se ve la mitad del mapa, más grande
    camara.startFollow(this.jugador.sprite, true, 0.1, 0.1) // sigue al jugador con suavidad

    // ---------- #91: el intercom parpadea si hay alguien conectado ----------
    this.intercoms = intercoms
    bus.on('intercom:state', ({ members = [] } = {}) => this.pintarIntercom(members))

    // ---------- #109: consolas interactivas ----------
    this.consolas = consolas
    // false = no secuestrar la tecla E para toda la página (se podrá escribir "e" en los inputs)
    this.teclaE = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E, false)
    this.iconoE = this.add
      .text(0, 0, '[E]', {
        fontSize: '12px',
        color: '#0f172a',
        backgroundColor: '#fde68a',
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(10)
      .setVisible(false)

    // ---------- #106: luces rojas en las salas con avería ----------
    this.zonas = zonas
    this.alarmas = new Map() // sala → rectángulo rojo
    bus.on('failure:alarm', ({ roomZone }) => this.encenderAlarma(roomZone))
    bus.on('failure:cleared', ({ roomZone }) => this.apagarAlarma(roomZone))

    // Siempre lo último: avisa a Vue de que ya puede mandar 'player:init'
    bus.emit('scene:ready', { x: inicio.x, y: inicio.y })
  }

  update(time, delta) {
    this.jugador.update()
    this.remotos.update(delta)
    this.puertas.update(this.posicionesJugadores())
    this.actualizarConsolaCercana()
  }

  // Dónde están todos los astronautas (yo y los demás): lo usan las puertas
  posicionesJugadores() {
    const posiciones = [this.jugador.sprite]
    for (const { sprite } of this.remotos.avatares.values()) posiciones.push(sprite)
    return posiciones
  }
  // #109: busca la consola más cercana, enseña [E] y emite console:interact al pulsarla
  actualizarConsolaCercana() {
    const { x, y } = this.jugador.sprite
    let cerca = null
    let mejor = RADIO_INTERACCION

    for (const consola of this.consolas) {
      if (!consola.sprite) continue
      // el sprite mide 32x32 y su origen es la esquina: el centro está a +16
      const d = Phaser.Math.Distance.Between(x, y, consola.sprite.x + 16, consola.sprite.y + 16)
      if (d < mejor) {
        mejor = d
        cerca = consola
      }
    }

    // Con un panel abierto (jugador congelado) no se enseña el icono ni se interactúa
    const puede = cerca && !this.jugador.congelado
    if (puede) {
      this.iconoE.setPosition(cerca.sprite.x + 16, cerca.sprite.y - 24).setVisible(true)
    } else {
      this.iconoE.setVisible(false)
    }

    // JustDown hay que llamarlo siempre: si no, una pulsación vieja se dispara al acercarte
    const pulsada = Phaser.Input.Keyboard.JustDown(this.teclaE)
    const escribiendo = ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)
    if (pulsada && puede && !escribiendo) {
      bus.emit('console:interact', { consoleId: cerca.id })
    }
  }

  // #91: los dos botones de intercom parpadean en verde mientras haya alguien conectado
  pintarIntercom(members) {
    const activo = members.length > 0
    for (const { sprite } of this.intercoms) {
      if (!sprite) continue
      if (activo && this.anims.exists('intercom-parpadeo')) sprite.play('intercom-parpadeo', true)
      else {
        sprite.stop()
        sprite.setFrame(0)
      }
      sprite.setTint(activo ? 0x4ade80 : 0xffffff) // verde si está activo
    }
  }

  // #106: rectángulo rojo encima de la sala, parpadeando suave
  encenderAlarma(roomZone) {
    if (this.alarmas.has(roomZone)) return
    const zona = this.zonas.find((z) => z.id === roomZone)
    if (!zona) return

    const luz = this.add
      .rectangle(zona.x + zona.w / 2, zona.y + zona.h / 2, zona.w, zona.h, 0xff3b3b, 0.25)
      .setStrokeStyle(3, 0xff7777)
      .setDepth(5) // encima del suelo y los muebles, debajo de los jugadores (10)

    // #153: rótulo «⚠ AVERÍA» encima de la sala
    const rotulo = this.add
      .text(zona.x + zona.w / 2, zona.y + 14, '⚠ AVERÍA', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#ff7777',
        backgroundColor: '#0b1420',
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(15)

    // Con «reducir movimiento» el rojo y el rótulo se quedan fijos y la cámara no tiembla
    if (!sinMovimiento()) {
      this.tweens.add({ targets: luz, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 })
      this.tweens.add({ targets: rotulo, y: rotulo.y - 4, duration: 600, yoyo: true, repeat: -1 })
      this.cameras.main.shake(250, 0.004) // un solo temblor corto
    }
    this.alarmas.set(roomZone, { luz, rotulo })
  }

  // #153: al reparar, la sala hace un destello cian y se apaga
  apagarAlarma(roomZone) {
    const alarma = this.alarmas.get(roomZone)
    if (!alarma) return
    this.alarmas.delete(roomZone)
    const { luz, rotulo } = alarma
    this.tweens.killTweensOf([luz, rotulo])
    rotulo.destroy()

    if (sinMovimiento()) {
      luz.destroy()
      return
    }
    luz.setFillStyle(0x65d9e8, 0.4).setStrokeStyle(3, 0x65d9e8).setAlpha(1)
    this.tweens.add({ targets: luz, alpha: 0, duration: 700, onComplete: () => luz.destroy() })
  }
}
