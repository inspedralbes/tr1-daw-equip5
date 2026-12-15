import { getRoomOfPlayer } from '../state/rooms.js'
import { registrarPeticionRtc } from '../db/logsRepository.js'

const MENSAJES_ERROR = {
  INVALID_PAYLOAD: 'Datos de señalización WebRTC no válidos',
  PEER_NOT_ALLOWED: 'El destinatario no está en tu misma sala o zona de llamada',
}

function emitirError(socket, code, to) {
  socket.emit('rtc:error', {
    code,
    ...(to ? { to } : {}),
    message: MENSAJES_ERROR[code] ?? code,
  })
}

// Comprueba que emisor y destinatario están en la misma nave y, si tienen
// zoneId o callGroupId asignados, que coinciden en el mismo grupo de llamada.
function puedenHablar(socketId, targetId) {
  if (typeof targetId !== 'string' || !targetId || targetId === socketId) {
    return { ok: false, code: 'INVALID_PAYLOAD' }
  }

  const room = getRoomOfPlayer(socketId)
  if (!room) return { ok: false, code: 'PEER_NOT_ALLOWED' }

  const emisor = room.players.get(socketId)
  const receptor = room.players.get(targetId)
  if (!emisor || !receptor) return { ok: false, code: 'PEER_NOT_ALLOWED' }

  // Prioridad: zona (sala o intercom) > llamada de proximidad (#90)
  const grupoEmisor = emisor.groupId ?? emisor.callId ?? null
  const grupoReceptor = receptor.groupId ?? receptor.callId ?? null

  if (grupoEmisor !== null || grupoReceptor !== null) {
    if (!grupoEmisor || grupoEmisor !== grupoReceptor) {
      return { ok: false, code: 'PEER_NOT_ALLOWED' }
    }
  }

  return { ok: true }
}

export function registerRtcHandlers(io, socket) {
  // Relay de oferta SDP (rtc:offer y webrtc:offer)
  const onOffer = (payload) => {
    const { to, sdp, signal } = payload ?? {}
    const datosSdp = sdp ?? signal
    if (!to || !datosSdp) return emitirError(socket, 'INVALID_PAYLOAD', to)

    const validacion = puedenHablar(socket.id, to)
    if (!validacion.ok) return emitirError(socket, validacion.code, to)

    const receptorSocket = io.sockets.sockets.get(to)
    if (receptorSocket) {
      registrarPeticionRtc({
        emisorIp: socket.handshake.address,
        receptorIp: receptorSocket.handshake.address,
      }).catch((err) => console.error('No se pudo registrar la petición RTC en logs:', err))
    }

    io.to(to).emit('rtc:offer', { from: socket.id, sdp: datosSdp, signal: datosSdp })
    io.to(to).emit('webrtc:offer', { from: socket.id, sdp: datosSdp, signal: datosSdp })
  }

  // Relay de respuesta SDP (rtc:answer y webrtc:answer)
  const onAnswer = (payload) => {
    const { to, sdp, signal } = payload ?? {}
    const datosSdp = sdp ?? signal
    if (!to || !datosSdp) return emitirError(socket, 'INVALID_PAYLOAD', to)

    const validacion = puedenHablar(socket.id, to)
    if (!validacion.ok) return emitirError(socket, validacion.code, to)

    io.to(to).emit('rtc:answer', { from: socket.id, sdp: datosSdp, signal: datosSdp })
    io.to(to).emit('webrtc:answer', { from: socket.id, sdp: datosSdp, signal: datosSdp })
  }

  // Relay de candidatos ICE (rtc:ice-candidate, rtc:ice y webrtc:ice)
  const onIceCandidate = (payload) => {
    const { to, candidate, signal } = payload ?? {}
    const datosCandidate = candidate !== undefined ? candidate : signal
    if (!to || datosCandidate === undefined) {
      return emitirError(socket, 'INVALID_PAYLOAD', to)
    }

    const validacion = puedenHablar(socket.id, to)
    if (!validacion.ok) return emitirError(socket, validacion.code, to)

    io.to(to).emit('rtc:ice-candidate', { from: socket.id, candidate: datosCandidate })
    io.to(to).emit('webrtc:ice', { from: socket.id, candidate: datosCandidate })
  }

  // Relay de cierre explícito (rtc:hangup)
  const onHangup = (payload) => {
    const { to } = payload ?? {}
    if (typeof to !== 'string' || !to) return emitirError(socket, 'INVALID_PAYLOAD', to)

    const room = getRoomOfPlayer(socket.id)
    if (!room?.players.has(to)) return

    io.to(to).emit('rtc:hangup', { from: socket.id })
  }

  socket.on('rtc:offer', onOffer)
  socket.on('webrtc:offer', onOffer)

  socket.on('rtc:answer', onAnswer)
  socket.on('webrtc:answer', onAnswer)

  socket.on('rtc:ice-candidate', onIceCandidate)
  socket.on('rtc:ice', onIceCandidate)
  socket.on('webrtc:ice', onIceCandidate)

  socket.on('rtc:hangup', onHangup)
}
