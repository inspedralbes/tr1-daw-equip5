import {
  listRooms,
  createRoom,
  deleteRoomIfEmpty,
  summarize,
  joinRoom,
  leaveRoom,
  setReady,
  startGame,
  getRoomOfPlayer,
  gameStartedPayload,
  resetRoomForRematch,
} from "../state/rooms.js";
import { getUsuario } from "../state/usuarios.js";
import { avisarSalida } from "./room.js";
import { salirDeZona } from "./zonas.js";
import { startRoomLoop, stopRoomLoop } from "../state/gameLoop.js";
import { registrarSalidaJugador } from "../state/stats.js";
import { leaveCall } from "../state/llamadas.js";

export const LOBBY = "lobby";

const CREATE_COOLDOWN_MS = 5000;
const EMPTY_ROOM_TTL_MS = 60_000;

const MESSAGES = {
  INVALID_PAYLOAD: "Datos de la nave no válidos",
  MAP_NOT_FOUND: "El mapa no existe",
  ROOM_NOT_FOUND: "Esta nave ya no existe",
  ROOM_NAME_TAKEN: "Ya hay una nave con ese nombre",
  TOO_MANY_ROOMS: "Hay demasiadas naves creadas",
  RATE_LIMITED: "Espera unos segundos antes de crear otra nave",
  ROOM_FULL: "La nave está llena",
  ROOM_IN_MISSION: "Esta nave ya ha despegado",
  ALREADY_IN_ROOM: "Ya estás en otra nave",
  NOT_IN_ROOM: "No estás en ninguna nave",
  NOT_CAPTAIN: "Solo el capitán puede despegar",
  NOT_ENOUGH_PLAYERS: "Faltan tripulantes para despegar",
  NOT_EVERYONE_READY: "Todavía no estáis todos listos",
};

const fail = (code) => ({
  ok: false,
  error: { code, message: MESSAGES[code] },
});

// Envia la llista actualitzada a tothom qui és al lobby.
export const broadcastRooms = (io) =>
  io.to(LOBBY).emit("lobby:rooms-updated", { rooms: listRooms() });

export function iniciarBucleMision(io, room) {
  startRoomLoop(io, room, () => {
    broadcastRooms(io);
  });
}

export function registerLobbyHandlers(io, socket) {
  socket.join(LOBBY);
  let lastCreate = 0;

  socket.on("lobby:list-rooms", (_payload, cb) => {
    if (typeof cb !== "function") return;
    cb({ ok: true, data: { rooms: listRooms() } });
  });

  socket.on("lobby:create-room", (payload, cb) => {
    if (typeof cb !== "function") return;

    const name = typeof payload?.name === "string" ? payload.name.trim() : "";
    const { mapId, maxPlayers } = payload ?? {};
    if (
      name.length < 3 ||
      name.length > 30 ||
      typeof mapId !== "string" ||
      (maxPlayers !== undefined && !Number.isInteger(maxPlayers))
    ) {
      return cb(fail("INVALID_PAYLOAD"));
    }

    if (Date.now() - lastCreate < CREATE_COOLDOWN_MS)
      return cb(fail("RATE_LIMITED"));

    const usuario = getUsuario(socket.id);
    if (!usuario) return cb(fail("INVALID_PAYLOAD")); // no hauria de passar: cal fer user:hello abans

    if (getRoomOfPlayer(socket.id)) return cb(fail("ALREADY_IN_ROOM"));

    const result = createRoom({ name, mapId, maxPlayers });
    if (result.error) return cb(fail(result.error));

    const { room } = result;

    const joined = joinRoom(room.id, usuario);
    if (joined.error) {
      deleteRoomIfEmpty(room.id);
      return cb(fail(joined.error));
    }

    lastCreate = Date.now();
    socket.join(room.id);

    cb({ ok: true, data: { room: summarize(room) } });
    broadcastRooms(io);

    setTimeout(() => {
      if (deleteRoomIfEmpty(room.id)) broadcastRooms(io);
    }, EMPTY_ROOM_TTL_MS);
  });

  socket.on("lobby:join-room", (payload, cb) => {
    if (typeof cb !== "function") return;

    const usuario = getUsuario(socket.id);
    if (!usuario) return cb(fail("INVALID_PAYLOAD"));

    const result = joinRoom(payload?.roomId, usuario);
    if (result.error) return cb(fail(result.error));

    socket.join(result.room.id);

    cb({ ok: true, data: { room: summarize(result.room) } });
    broadcastRooms(io);
  });

  socket.on("lobby:leave-room", (_payload, cb) => {
    const room = getRoomOfPlayer(socket.id);
    salirDeZona(socket, room, room?.players.get(socket.id));
    if (room?.enMision) registrarSalidaJugador(room, socket.id);
    const roomId = leaveRoom(socket.id);
    if (!room || room.players.size === 0) {
      stopRoomLoop(roomId);
    }
    if (roomId) socket.leave(roomId);
    avisarSalida(io, roomId, socket.id);

    if (typeof cb === "function") cb({ ok: true });
    broadcastRooms(io);
  });

  socket.on("lobby:ready", (payload) => {
    setReady(socket.id, payload?.ready);
    broadcastRooms(io);
  });

  socket.on("lobby:start-game", (_payload, cb) => {
    if (typeof cb !== "function") return;

    const result = startGame(socket.id);
    if (result.error) return cb(fail(result.error));

    cb({ ok: true });
    io.to(result.room.id).emit("game:started", gameStartedPayload(result.room));
    io.to(result.room.id).emit("intro:skip-progress", { count: 0, total: result.room.players.size });
    broadcastRooms(io);
  });
  // «Repetir» al acabar la partida: la nave vuelve al hangar con la misma tripulación.
  // Basta con que lo pida uno: el servidor resetea la nave y avisa a todos.
  socket.on("game:restart-request", (_payload, cb) => {
    const responder = (respuesta) => typeof cb === "function" && cb(respuesta);

    const room = getRoomOfPlayer(socket.id);
    if (!room) return responder(fail("NOT_IN_ROOM"));

    const estado = room.mission?.status;
    if (estado !== "won" && estado !== "lost") {
      return responder({
        ok: false,
        error: { code: "GAME_NOT_FINISHED", message: "La partida todavía no ha terminado" },
      });
    }

    stopRoomLoop(room.id);
    for (const jugador of room.players.values()) {
      const s = io.sockets.sockets.get(jugador.id);
      if (s) salirDeZona(s, room, jugador);
      leaveCall(jugador.id);
    }
    resetRoomForRematch(room);

    io.to(room.id).emit("game:reset-to-lobby", { room: summarize(room) });
    broadcastRooms(io);
    responder({ ok: true });
  });
}