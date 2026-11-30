import { getMap } from "../state/rooms.js";
import { zonaEn, canalDeZona } from "../state/zonas.js";

// Saca al jugador de su zona actual (si está en una) y avisa
export function salirDeZona(socket, room, jugador) {
  const zoneId = jugador?.zoneId;
  if (!zoneId) return;

  const canal = canalDeZona(room.id, zoneId);
  socket.leave(canal);
  jugador.zoneId = null;

  socket.emit("zone:left", { zoneId }); // a él
  socket.to(canal).emit("zone:member-left", { zoneId, id: jugador.id }); // a los que se quedan
}

// Llamar cada vez que el jugador cambia de posición
export function actualizarZona(socket, room, jugador) {
  const zona = zonaEn(getMap(room.mapId), jugador.x, jugador.y);
  const nueva = zona?.id ?? null;
  const anterior = jugador.zoneId ?? null;

  if (nueva === anterior) return; // solo se avisa cuando CAMBIA

  salirDeZona(socket, room, jugador);
  if (!zona) return; // ahora está en un pasillo

  const canal = canalDeZona(room.id, zona.id);
  const miembros = [...room.players.values()]
    .filter((j) => j.id !== jugador.id && j.zoneId === zona.id)
    .map((j) => j.id);

  socket.join(canal);
  jugador.zoneId = zona.id;

  socket.emit("zone:entered", {
    zoneId: zona.id,
    type: zona.type,
    name: zona.name,
    members: miembros,
  });
  socket
    .to(canal)
    .emit("zone:member-joined", { zoneId: zona.id, id: jugador.id });
}
