import { getRoomOfPlayer, getRooms, getMap } from '../state/rooms.js'
import { validarMovimiento } from '../state/movimiento.js'
import { actualizarZona } from './zonas.js'
import { recalcularProximidad } from '../state/llamadas.js'

// Nombres de los eventos. Tienen que coincidir con lo que emite/escucha el cliente
// (services/movimiento.js y PlazaCanvas.vue) y con doc/protocol.md.
export const EVENTO_MOVER = 'player:move' // cliente -> servidor: { x, y, dir, anim? }
export const EVENTO_CORREGIR = 'player:correct' // servidor -> cliente: { x, y }
export const EVENTO_POSICIONES = 'server:positions' // servidor -> cliente: [{ id, x, y, dir, anim }]
export const EVENTO_POSICIONES_PROTO = 'players:positions' // servidor -> cliente: { positions, ts }

export const TICK_MS = 100 // 10 Hz (cada 100 ms)

// Salas donde algún jugador se ha movido desde el último tick
const salasSucias = new Set()

export function registerMovimientoHandlers(socket) {
  const onMover = (datos) => {
    const room = getRoomOfPlayer(socket.id)
    const jugador = room?.players.get(socket.id)
    if (!jugador) return // no está en ninguna nave: se ignora

    const { ok, motivo } = validarMovimiento(jugador, datos, getMap(room.mapId))

    if (ok) {
      salasSucias.add(room.id)
      actualizarZona(socket, room, jugador) // ¿ha cambiado de zona? (#76)
      recalcularProximidad(room)
      return
    }

    // Payload mal formado: se ignora sin más. Movimiento imposible: se le
    // devuelve a la última posición buena para que el cliente se recoloque.
    if (motivo !== 'INVALID_PAYLOAD') {
      socket.emit(EVENTO_CORREGIR, { x: jugador.x, y: jugador.y })
    }
  }

  socket.on(EVENTO_MOVER, onMover)
  socket.on('client:move', onMover)
}

// Tick del servidor: cada TICK_MS difunde en lote (batch) las posiciones de cada sala
// en la que haya habido movimiento.
export function iniciarTickPosiciones(io) {
  return setInterval(() => {
    if (salasSucias.size === 0) return

    const ts = Date.now()

    for (const room of getRooms()) {
      if (!salasSucias.has(room.id)) continue

      const positions = []
      for (const j of room.players.values()) {
        if (j.x === undefined || j.y === undefined) continue
        positions.push({
          id: j.id,
          x: j.x,
          y: j.y,
          dir: j.dir ?? 'down',
          anim: j.anim ?? 'idle',
        })
      }

      if (positions.length === 0) continue

      io.to(room.id).volatile.emit(EVENTO_POSICIONES, positions)
      io.to(room.id).volatile.emit(EVENTO_POSICIONES_PROTO, { positions, ts })
    }

    salasSucias.clear()
  }, TICK_MS)
}
