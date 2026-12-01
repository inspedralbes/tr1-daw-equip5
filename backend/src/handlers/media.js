import { setMedia } from "../state/rooms.js";

// Estado del micro y la cámara (doc/protocol.md §3.6)
export const EVENTO_MEDIA = "media:state"; // cliente -> servidor: { audio, video }
export const EVENTO_MEDIA_CAMBIO = "media:state-changed"; // servidor -> cliente: { id, audio, video }

export function registerMediaHandlers(socket) {
  socket.on(EVENTO_MEDIA, (datos) => {
    const res = setMedia(socket.id, datos);

    // Payload mal formado, o no está en ninguna nave, o no ha cambiado nada: se ignora
    if (res.error || !res.changed) return;

    // A los demás de la nave (el que cambia ya conoce su propio estado)
    socket.to(res.room.id).emit(EVENTO_MEDIA_CAMBIO, {
      id: socket.id,
      audio: res.player.media.audio,
      video: res.player.media.video,
    });
  });
}