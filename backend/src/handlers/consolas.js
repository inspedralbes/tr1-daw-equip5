import { getRoomOfPlayer, getMap } from "../state/rooms.js";

export const EVENTO_CONSOLE_OPEN = "client:consoleOpen"; // cliente -> servidor: { consoleId }
export const EVENTO_PANEL_DATA = "server:panelData"; // servidor -> cliente: datos del panel

export function registerConsolasHandlers(socket) {
  socket.on(EVENTO_CONSOLE_OPEN, ({ consoleId } = {}) => {
    const room = getRoomOfPlayer(socket.id);
    const jugador = room?.players.get(socket.id);
    if (!jugador) return;

    const consola = getMap(room.mapId)?.consoles?.find((c) => c.id === consoleId);
    if (!consola) return;

    // 1) El servidor confirma que el jugador está en la sala de la consola
    if (jugador.zoneId !== consola.roomZone) return;

    // 2) Y que esa sala tiene una avería activa
    const averia = room.mission?.averias?.find((a) => a.zoneId === consola.roomZone);
    if (!averia) return;

    socket.emit(EVENTO_PANEL_DATA, {
      consoleId,
      zoneId: consola.roomZone,
      failureId: averia.id,
      nombre: averia.nombre,
      tipo: averia.tipo,
      createdAt: averia.createdAt,
      // TODO: sustituir por el contenido de data/failures/*.json cuando exista
      wires: [
        { id: 1, color: "#e53935" },
        { id: 2, color: "#1e88e5" },
        { id: 3, color: "#fdd835" },
      ],
    });
  });
}