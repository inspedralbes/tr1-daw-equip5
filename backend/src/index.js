import express from "express";
import http from "http";
import { Server } from "socket.io";
import { registerLobbyHandlers, broadcastRooms, iniciarBucleMision } from "./handlers/lobby.js";
import { registerRoomHandlers, avisarSalida } from "./handlers/room.js";
import {
  registerMovimientoHandlers,
  iniciarTickPosiciones,
} from "./handlers/movimiento.js";
import { registerRtcHandlers } from "./handlers/rtc.js";
import { registerIntroHandlers } from "./handlers/intro.js";

import {
  setUsuario,
  eliminarUsuario,
  listarUsuarios,
} from "./state/usuarios.js";

import { salirDeZona } from "./handlers/zonas.js";
import { leaveRoom, getRoomOfPlayer } from "./state/rooms.js";
import { stopRoomLoop } from "./state/gameLoop.js";
import { leaveCall } from "./state/llamadas.js";
import { registrarSalidaJugador } from "./state/stats.js";
import { initDb } from "./db/initDb.js";
import { statsRouter } from "./routes/stats.js";

import { registerMediaHandlers } from "./handlers/media.js";
import { registerConsolasHandlers } from "./handlers/consolas.js";

const app = express();
const server = http.createServer(app); // HTTP server shared by Express and Socket.IO
const io = new Server(server);

const PORT = process.env.BACKEND_PORT || 3000;

app.get("/api/estado", (req, res) => {
  res.json({ ok: true });
});

app.use("/api/stats", statsRouter);

// Manda a todo el mundo quién está conectado al hangar.
// Las naves van aparte, por lobby:rooms-updated (ver handlers/lobby.js).
function enviarEstadoLobby() {
  io.emit("lobby:users-updated", { users: listarUsuarios() });
}

io.on("connection", (socket) => {
  console.log("Conectado:", socket.id);

  registerLobbyHandlers(io, socket); // eventos lobby:list-rooms, lobby:create-room, lobby:join-room...
  registerRoomHandlers(io, socket);
  registerMovimientoHandlers(socket);
  registerMediaHandlers(socket);
  registerConsolasHandlers(socket);
  registerRtcHandlers(io, socket);
  registerIntroHandlers(io, socket);

  // El jugador dice quién es (nombre + color) al entrar en el hangar
  socket.on("user:hello", (datos) => {
    const name = String(datos?.name || "")
      .trim()
      .slice(0, 16);
    if (name.length < 2) return;

    setUsuario(socket.id, { name, color: datos.avatar || "#64b5f6" });

    enviarEstadoLobby();
  });

  socket.on("disconnect", () => {
    console.log("Desconectado:", socket.id);
    const room = getRoomOfPlayer(socket.id);
    salirDeZona(socket, room, room?.players.get(socket.id)); // ← nuevo: avisa a los de su zona
    if (room?.enMision) registrarSalidaJugador(room, socket.id);
    leaveCall(socket.id);

    const roomId = leaveRoom(socket.id);

    // Si se ha marchado el último jugador, detener el temporizador
    if (room && room.players.size === 0) {
      stopRoomLoop(room.id);
    }

    avisarSalida(io, roomId, socket.id);
    // Si se va durante la introducción, el resto puede quedarse esperando su voto: recalculamos
    if (room && room.enMision && room.players.size > 0) {
      io.to(room.id).emit("intro:skip-progress", {
        count: room.introSkips.size,
        total: room.players.size,
      });
      if (room.introSkips.size >= room.players.size && !room.mission) {
        iniciarBucleMision(io, room);
      }
    }
    eliminarUsuario(socket.id);
    enviarEstadoLobby();
    broadcastRooms(io);
  });
});

iniciarTickPosiciones(io);

initDb()
  .catch((err) => console.error("No se ha podido preparar la BD de estadísticas:", err.message));

server.listen(PORT, () => {
  console.log(`Servidor en el puerto ${PORT}`);
});
