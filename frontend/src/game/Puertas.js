// Puertas automáticas de la nave: se abren cuando alguien se acerca y se cierran al irse.
// Son solo decoración: no bloquean el paso (las colisiones las pone la capa «paredes»).

const FOTOGRAMAS = 6 // 0 = cerrada … 5 = abierta (frontend/scripts/mapa/generar_sprites.py)
const DISTANCIA = 48 // px alrededor de la puerta a los que se abre (un tile y medio)

const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default class Puertas {
  constructor(scene, puertas) {
    this.scene = scene
    this.crearAnimaciones()

    this.puertas = puertas.map((puerta) => {
      const clave = `puerta-${puerta.orientacion}`
      const sprite = scene.add.sprite(puerta.x, puerta.y, clave, 0).setOrigin(0, 0).setDepth(4)
      return { ...puerta, clave, sprite, abierta: false }
    })
  }

  crearAnimaciones() {
    for (const orientacion of ['h', 'v']) {
      const clave = `puerta-${orientacion}`
      if (this.scene.anims.exists(`${clave}-abrir`)) continue

      this.scene.anims.create({
        key: `${clave}-abrir`,
        frames: this.scene.anims.generateFrameNumbers(clave, { start: 0, end: FOTOGRAMAS - 1 }),
        frameRate: 24,
      })
      this.scene.anims.create({
        key: `${clave}-cerrar`,
        frames: this.scene.anims.generateFrameNumbers(clave, { start: FOTOGRAMAS - 1, end: 0 }),
        frameRate: 24,
      })
    }
  }

  // ¿Hay alguien (sus pies) cerca de esta puerta?
  hayAlguien(puerta, posiciones) {
    return posiciones.some(
      ({ x, y }) =>
        x > puerta.x - DISTANCIA &&
        x < puerta.x + puerta.w + DISTANCIA &&
        y + 8 > puerta.y - DISTANCIA &&
        y + 8 < puerta.y + puerta.h + DISTANCIA,
    )
  }

  // posiciones: [{ x, y }] de todos los jugadores (el local y los remotos)
  update(posiciones) {
    for (const puerta of this.puertas) {
      const abrir = this.hayAlguien(puerta, posiciones)
      if (abrir === puerta.abierta) continue // solo se anima cuando cambia

      puerta.abierta = abrir
      if (sinMovimiento()) {
        puerta.sprite.anims.stop()
        puerta.sprite.setFrame(abrir ? FOTOGRAMAS - 1 : 0)
      } else {
        puerta.sprite.play(`${puerta.clave}-${abrir ? 'abrir' : 'cerrar'}`)
      }
    }
  }
}
