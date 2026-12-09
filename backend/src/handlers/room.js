import { getRoomOfPlayer } from "../state/rooms.js";
import { actualizarZona } from "./zonas.js";
import {
  buildShipStatePayload,
  validateRepairAttempt,
  readManualNote,
  getBreakdownInZone,
  buildPanelPayload
} from "../state/gameLoop.js";
import { registrarFinOperador, registrarCambioOperador } from "../state/stats.js";
import { buildIceServers } from "../services/iceServers.js";

export function avisarSalida(io, roomId, socketId) {
  if (!roomId) return;
  io.to(roomId).emit("room:player-left", { id: socketId });
}

export function registerRoomHandlers(io, socket) {
  socket.on("room:enter", (payload, cb) => {
    if (typeof cb !== "function") return;

    const room = getRoomOfPlayer(socket.id);
    if (!room) return cb({ ok: false, error: { code: "NOT_IN_ROOM", message: "No estás en ninguna nave" } });

    const yo = room.players.get(socket.id);
    if (yo.x === undefined && Number.isFinite(payload?.x) && Number.isFinite(payload?.y)) {
      yo.x = payload.x; yo.y = payload.y;
    }
    yo.dir ??= "down"; yo.anim ??= "idle";

    const otros = [...room.players.values()].filter((j) => j.id !== socket.id && j.x !== undefined);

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
      const payload = buildPanelPayload(averia);
      
      if (!payload || !payload.mecanica) {
        socket.emit("server:panelData", {
          id: averia.id,
          zoneId: averia.zoneId,
          sala: averia.nombre || yo.zoneId,
          titulo: averia.tipo || "Avería Crítica",
          mecanica: averia.mecanica,
          descripcion: averia.descripcion || "Reparación requerida.",
          config: averia.publicConfig || {},
          lockedForUser: false
        });
      } else {
        socket.emit("server:panelData", payload);
      }
    }
  });

  // Extraemos el callback dinámicamente para evitar bloqueos
  socket.on("client:readManual", (...args) => {
    const cb = args.length > 0 && typeof args[args.length - 1] === "function" ? args[args.length - 1] : null;
    const room = getRoomOfPlayer(socket.id);
    
    if (!room) {
      if (cb) cb({ ok: false, message: "No estás en una sala." });
      return;
    }
    const res = readManualNote(io, room, socket.id);
    if (cb) cb(res);
  });

  socket.on("client:repairAttempt", (...args) => {
    const cb = args.length > 0 && typeof args[args.length - 1] === "function" ? args[args.length - 1] : null;
    const payload = args.length > 1 ? args[0] : {};
    
    const room = getRoomOfPlayer(socket.id);
    const yo = room?.players.get(socket.id);
    if (!room || !yo?.zoneId) {
      if (cb) cb({ ok: false, message: "No estás dentro de una sala." });
      return;
    }

    const respuesta = payload?.respuesta ?? payload?.answer;
    const resultado = validateRepairAttempt(io, room, socket.id, yo.zoneId, respuesta);
    if (cb) cb(resultado);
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

  // --- EVENTOS DEL OPERADOR ---
  socket.on("operator:release", () => {
    const room = getRoomOfPlayer(socket.id);
    if (room && room.mission && room.mission.operador === socket.id) {
      room.mission.operador = null;
      room.mission.swapRequest = null;
      registrarFinOperador(room);
      io.to(room.id).emit("server:shipState", buildShipStatePayload(room));
    }
  });

  socket.on("operator:request-swap", (payload, cb) => {
    const room = getRoomOfPlayer(socket.id);
    const yo = room?.players.get(socket.id);
    if (!room || !yo) return;

    if (room.mission && room.mission.operador && room.mission.operador !== socket.id) {
      room.mission.swapRequest = { fromId: socket.id, fromName: yo.name || "Un tripulante" };
      io.to(room.id).emit("server:shipState", buildShipStatePayload(room));
      if (typeof cb === "function") cb({ ok: true });
    }
  });

  socket.on("operator:answer-swap", (payload) => {
    const room = getRoomOfPlayer(socket.id);
    if (!room || !room.mission) return;

    if (room.mission.operador === socket.id && room.mission.swapRequest) {
      const requesterId = room.mission.swapRequest.fromId;
      room.mission.swapRequest = null;

      if (payload.accept) {
        room.mission.operador = requesterId; // Cede el puesto
        registrarCambioOperador(room, requesterId);
        io.to(requesterId).emit('server:manualUpdate', room.mission.manualLog);
        io.to(requesterId).emit('client:forceOpenManual');
      }
      io.to(room.id).emit("server:shipState", buildShipStatePayload(room));
    }
  });
}