import { getMap } from "../state/rooms.js";
import { zonaEn, canalDeZona, grupoDeZona } from "../state/zonas.js";
import { getBreakdownInZone, buildPanelPayload } from "../state/gameLoop.js";

export function miembrosIntercom(room) {
  return [...room.players.values()]
    .filter((j) => j.groupId === "intercom")
    .map((j) => j.id);
}

function avisarIntercom(socket, room) {
  socket.nsp
    .to(room.id)
    .emit("intercom:state", { members: miembrosIntercom(room) });
}

export function salirDeZona(socket, room, jugador) {
  const zoneId = jugador?.zoneId;
  if (!zoneId) return;

  const canal = canalDeZona(room.id, jugador.groupId);
  socket.leave(canal);
  const eraIntercom = jugador.groupId === "intercom"; // antes de borrar groupId
  jugador.zoneId = null;
  jugador.groupId = null;

  socket.emit("zone:left", { zoneId });
  socket.to(canal).emit("zone:member-left", { zoneId, id: jugador.id });
  if (eraIntercom) avisarIntercom(socket, room); // ya sin él (#91)
}

export function actualizarZona(socket, room, jugador) {
  const zona = zonaEn(getMap(room.mapId), jugador.x, jugador.y);
  const nueva = zona?.id ?? null;
  const anterior = jugador.zoneId ?? null;

  if (nueva === anterior) return;

  salirDeZona(socket, room, jugador);
  if (!zona) return;

  const grupo = grupoDeZona(zona);
  const canal = canalDeZona(room.id, grupo);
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



  const averiaActiva = getBreakdownInZone(room, zona.id);
  if (averiaActiva) {
    socket.emit("server:panelData", buildPanelPayload(averiaActiva, socket.id));
  }

  socket.to(canal).emit("zone:member-joined", {
    zoneId: zona.id,
    groupId: grupo,
    id: jugador.id,
  });
  if (grupo === "intercom") avisarIntercom(socket, room);
}