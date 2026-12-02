import { getRoomOfPlayer } from "../state/rooms.js";
import { actualizarZona } from "./zonas.js";
import { buildShipStatePayload } from "../state/gameLoop.js";
import { buildIceServers } from "../services/iceServers.js";

export function avisarSalida(io, roomId, socketId) {
  if (!roomId) return;
  io.to(roomId).emit("room:player-left", { id: socketId });
}

export function registerRoomHandlers(io, socket) {
  socket.on("room:enter", (payload, cb) => {
    if (typeof cb !== "function") return;

    const room = getRoomOfPlayer(socket.id);
    if (!room) {
      return cb({
        ok: false,
        error: { code: "NOT_IN_ROOM", message: "No estás en ninguna nave" },
      });
    }

    const yo = room.players.get(socket.id);

    if (
      yo.x === undefined &&
      Number.isFinite(payload?.x) &&
      Number.isFinite(payload?.y)
    ) {
      yo.x = payload.x;
      yo.y = payload.y;
    }
    yo.dir ??= "down";
    yo.anim ??= "idle";

    const otros = [...room.players.values()].filter(
      (j) => j.id !== socket.id && j.x !== undefined,
    );

    cb({
      ok: true,
      data: {
        self: yo,
        players: otros,
        shipState: room.mission ? buildShipStatePayload(room) : null,
        iceServers: buildIceServers(socket.id),
      },
    });

    socket.to(room.id).emit("room:player-joined", { player: yo });
    actualizarZona(socket, room, yo);
  });
}