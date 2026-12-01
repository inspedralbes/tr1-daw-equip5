import { votarSaltarIntro } from "../state/rooms.js";

// Vídeo de introducción: hace falta que TODA la tripulación pulse "saltar"
// para que se cierre en todos los clientes a la vez.
export function registerIntroHandlers(io, socket) {
  socket.on("intro:skip", () => {
    const resultado = votarSaltarIntro(socket.id);
    if (resultado.error) return;

    io.to(resultado.room.id).emit("intro:skip-progress", {
      count: resultado.count,
      total: resultado.total,
    });
  });
}
