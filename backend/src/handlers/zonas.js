import { getMap } from "../state/rooms.js";
import { zonaEn, canalDeZona, grupoDeZona } from "../state/zonas.js";

// Saca al jugador de su zona actual (si está en una) y avisa
export function salirDeZona(socket, room, jugador) {
  const zoneId = jugador?.zoneId;
  if (!zoneId) return;

  const canal = canalDeZona(room.id, jugador.groupId);
  socket.leave(canal);
  jugador.zoneId = null;
  jugador.groupId = null;

  socket.emit("zone:left", { zoneId });
  socket.to(canal).emit("zone:member-left", { zoneId, id: jugador.id });
}

// Llamar cada vez que el jugador cambia de posición
export function actualizarZona(socket, room, jugador) {
  const zona = zonaEn(getMap(room.mapId), jugador.x, jugador.y);
  const nueva = zona?.id ?? null;
  const anterior = jugador.zoneId ?? null;

  if (nueva === anterior) return; // solo se avisa cuando CAMBIA

  salirDeZona(socket, room, jugador);
  if (!zona) return; // ahora está en un pasillo

  const grupo = grupoDeZona(zona);
  const canal = canalDeZona(room.id, grupo);
  // miembros = los del mismo GRUPO (si es intercom, incluye al del otro intercom)
  const miembros = [...room.players.values()]
    .filter((j) => j.id !== jugador.id && j.groupId === grupo)
    .map((j) => j.id);

  socket.join(canal);
  jugador.zoneId = zona.id;
  jugador.groupId = grupo;

  socket.emit("zone:entered", {
    zoneId: zona.id,
    groupId: grupo,
    type: zona.type,
    name: zona.name,
    members: miembros,
  });
  socket.to(canal).emit("zone:member-joined", {
    zoneId: zona.id,
    groupId: grupo,
    id: jugador.id,
  });
}
