import { getRoomOfPlayer, getMap } from "../state/rooms.js";
import { validarMovimiento } from "../state/movimiento.js";
import { actualizarZona } from "./zonas.js";

export const EVENTO_MOVER = "client:move";
export const EVENTO_CORREGIR = "player:correct";

export function registerMovimientoHandlers(socket) {
  socket.on(EVENTO_MOVER, (datos) => {
    const room = getRoomOfPlayer(socket.id);
    const jugador = room?.players.get(socket.id);
    if (!jugador) return;

    const { ok, motivo } = validarMovimiento(
      jugador,
      datos,
      getMap(room.mapId),
    );

    // Payload mal formado: se ignora sin más. Movimiento imposible: se le
    // devuelve a la última posición buena para que el cliente se recoloque.
    if (!ok && motivo !== "INVALID_PAYLOAD") {
      socket.emit(EVENTO_CORREGIR, { x: jugador.x, y: jugador.y });
    }

    // Movimiento válido: ¿ha cambiado de zona?
    if (ok) actualizarZona(socket, room, jugador);
  });
}
