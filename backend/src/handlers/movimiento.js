import { getRoomOfPlayer, getMap } from '../state/rooms.js'
import { validarMovimiento } from '../state/movimiento.js'
 
// Nombres de los eventos. Tienen que coincidir con lo que emite/escucha el cliente
// (services/movimiento.js) y con doc/protocol.md. Cambiad SOLO aquí si hace falta.
export const EVENTO_MOVER = 'player:move'
export const EVENTO_CORREGIR = 'player:correct' // servidor -> cliente: { x, y }
 
export function registerMovimientoHandlers(socket) {
  socket.on(EVENTO_MOVER, (datos) => {
    const room = getRoomOfPlayer(socket.id)
    const jugador = room?.players.get(socket.id)
    if (!jugador) return // no está en ninguna nave: se ignora

    const { ok, motivo } = validarMovimiento(jugador, datos, getMap(room.mapId))

    if (ok) {
      // Posición válida: se la enviamos al resto de la nave
      socket.to(room.id).emit('players:positions', {
        positions: [{ id: socket.id, x: jugador.x, y: jugador.y, dir: jugador.dir, anim: jugador.anim }],
        ts: Date.now(),
      })
      return
    }

    // Payload mal formado: se ignora. Movimiento imposible: se le devuelve
    // a la última posición buena para que el cliente se recoloque.
    if (motivo !== 'INVALID_PAYLOAD') {
      socket.emit(EVENTO_CORREGIR, { x: jugador.x, y: jugador.y })
    }
  })
}
 