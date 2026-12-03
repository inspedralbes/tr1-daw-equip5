import { getRoomOfPlayer } from "../state/rooms.js";
import { actualizarZona } from "./zonas.js";
import {
  buildShipStatePayload,
  validateRepairAttempt,
  readManualNote,
  getBreakdownInZone, 
  buildPanelPayload  
} from "../state/gameLoop.js";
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
      (j) => j.id !== socket.id && j.x !== undefined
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

  socket.on("client:requestPanel", () => {
    const room = getRoomOfPlayer(socket.id);
    const yo = room?.players.get(socket.id);
    if (!room || !yo) return;

    const averia = getBreakdownInZone(room, yo.zoneId);
    if (averia) {
      socket.emit("server:panelData", buildPanelPayload(averia, socket.id));
    }
  });

  socket.on("client:readManual", (payload, cb) => {
    const room = getRoomOfPlayer(socket.id);
    const yo = room?.players.get(socket.id);
    if (!room || !yo) {
      if (typeof cb === "function") {
        cb({ ok: false, message: "No estás en una sala." });
      }
      return;
    }

    const res = readManualNote(io, room, socket.id, payload?.spawnId);
    if (typeof cb === "function") cb(res);
  });

  socket.on("client:repairAttempt", (payload, cb) => {
    const room = getRoomOfPlayer(socket.id);
    const yo = room?.players.get(socket.id);
    if (!room || !yo?.zoneId) {
      if (typeof cb === "function") {
        cb({ ok: false, message: "No estás dentro de una sala." });
      }
      return;
    }

    const respuesta = payload?.respuesta ?? payload?.answer;
    const resultado = validateRepairAttempt(
      io,
      room,
      socket.id,
      yo.zoneId,
      respuesta
    );

    if (typeof cb === "function") cb(resultado);
  });

  socket.on("crew:help-request", (payload) => {
    const room = getRoomOfPlayer(socket.id);
    const yo = room?.players.get(socket.id);
    if (!room || !yo || !payload?.to) return;

    io.to(payload.to).emit("server:helpRequested", {
      fromId: socket.id,
      fromName: payload.fromName || yo.name || "Un tripulante",
      zoneId: payload.zoneId ?? yo.zoneId ?? null,
    });
  });
}