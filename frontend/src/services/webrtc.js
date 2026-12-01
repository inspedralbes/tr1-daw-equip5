import SimplePeer from 'simple-peer/simplepeer.min.js'
import { socket } from '@/services/socket'
import { useCallStore } from '@/stores/call'
import { useUserStore } from '@/stores/user'

// Servicio WebRTC en el cliente con simple-peer (#83)
// Topología mesh: una instancia de SimplePeer por cada compañero en la misma sala/zona.
// Quien acaba de entrar a la zona (recibe zone:entered / server:callStart con members)
// actúa como initiator: true frente a cada miembro existente.

const STUN_POR_DEFECTO = [{ urls: 'stun:stun.l.google.com:19302' }]

const peers = new Map() // peerId -> SimplePeer instance
let activo = false

function obtenerConfigIce(callStore) {
  const iceServers =
    Array.isArray(callStore.iceServers) && callStore.iceServers.length > 0
      ? callStore.iceServers
      : STUN_POR_DEFECTO
  return { iceServers }
}

async function asegurarStreamLocal(callStore) {
  if (callStore.localStream) return callStore.localStream
  if (callStore.permission === 'denied' || callStore.permission === 'unavailable') {
    return null
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    callStore.setPermission('unavailable')
    return null
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
    callStore.setPermission('granted')
    callStore.setLocalStream(stream)
    aplicarEstadoMediaLocal()
    return stream
  } catch {
    try {
      const soloAudio = await navigator.mediaDevices.getUserMedia({ audio: true })
      callStore.setPermission('granted')
      callStore.setLocalStream(soloAudio)
      aplicarEstadoMediaLocal()
      return soloAudio
    } catch {
      callStore.setPermission('denied')
      return null
    }
  }
}

export function aplicarEstadoMediaLocal() {
  const callStore = useCallStore()
  const userStore = useUserStore()
  const stream = callStore.localStream
  if (!stream) return

  const audioActivo = userStore.media?.audio ?? true
  const videoActivo = userStore.media?.video ?? true

  stream.getAudioTracks().forEach((t) => {
    t.enabled = audioActivo
  })
  stream.getVideoTracks().forEach((t) => {
    t.enabled = videoActivo
  })
}

export function crearPeer(peerId, initiator = false) {
  if (!peerId) return null
  const callStore = useCallStore()
  const userStore = useUserStore()
  if (peerId === userStore.id || peerId === socket.id) return null

  // Si ya existía una conexión previa con ese peer, la cerramos antes
  if (peers.has(peerId)) {
    cerrarPeer(peerId, false)
  }

  callStore.addPeer(peerId)

  const peer = new SimplePeer({
    initiator,
    trickle: true,
    stream: callStore.localStream || undefined,
    config: obtenerConfigIce(callStore),
  })

  peers.set(peerId, peer)

  peer.on('signal', (data) => {
    if (data.type === 'offer') {
      socket.emit('rtc:offer', { to: peerId, sdp: data })
    } else if (data.type === 'answer') {
      socket.emit('rtc:answer', { to: peerId, sdp: data })
    } else if (data.candidate) {
      socket.emit('rtc:ice-candidate', { to: peerId, candidate: data.candidate })
    }
  })

  peer.on('connect', () => {
    callStore.setPeerState(peerId, 'connected')
  })

  peer.on('stream', (remoteStream) => {
    callStore.setPeerStream(peerId, remoteStream)
    callStore.setPeerState(peerId, 'connected')
  })

  peer.on('track', (track, remoteStream) => {
    if (remoteStream) {
      callStore.setPeerStream(peerId, remoteStream)
      callStore.setPeerState(peerId, 'connected')
    }
  })

  peer.on('close', () => {
    peers.delete(peerId)
    callStore.removePeer(peerId)
  })

  peer.on('error', (err) => {
    console.warn(`[webrtc] Error con peer ${peerId}:`, err?.message || err)
    callStore.setPeerState(peerId, 'failed')
    cerrarPeer(peerId, false)
  })

  return peer
}

export function cerrarPeer(peerId, notificar = true) {
  const peer = peers.get(peerId)
  peers.delete(peerId)

  if (notificar && socket.connected) {
    socket.emit('rtc:hangup', { to: peerId })
  }

  if (peer) {
    try {
      peer.destroy()
    } catch {
      // ignorar errores al destruir
    }
  }

  const callStore = useCallStore()
  callStore.removePeer(peerId)
}

export function cerrarTodasLasLlamadas(notificar = true) {
  for (const peerId of [...peers.keys()]) {
    cerrarPeer(peerId, notificar)
  }
  const callStore = useCallStore()
  callStore.leaveCall()
}

// --- Handlers de eventos de Socket.IO ---

async function alEntrarEnZona(datos) {
  const { zoneId, groupId, members, peers: listaPeers } = datos ?? {}
  const grupo = groupId ?? zoneId
  const objetivos = Array.isArray(members) ? members : Array.isArray(listaPeers) ? listaPeers : []
  const callStore = useCallStore()

  // Si cambiamos de zona, cerramos las conexiones de la zona anterior
  if (callStore.groupId && callStore.groupId !== grupo) {
    cerrarTodasLasLlamadas(true)
  }

  callStore.setGroup(grupo ?? 'call')
  await asegurarStreamLocal(callStore)

  // Si mientras esperábamos la cámara ya hemos cambiado de zona, no abrimos nada (#90)
  if (callStore.groupId !== (grupo ?? 'call')) return

  // Quien acaba de entrar inicia la llamada (initiator: true) con cada miembro presente
  for (const id of objetivos) {
    if (id && id !== socket.id) {
      crearPeer(id, true)
    }
  }
}

function alSalirDeZona() {
  cerrarTodasLasLlamadas(true)
}

function alUnirseMiembro({ id } = {}) {
  if (!id || id === socket.id) return
  const callStore = useCallStore()
  // Lo registramos en el store; él nos enviará rtc:offer por ser quien acaba de entrar
  callStore.addPeer(id)
}

function alSalirMiembro({ id } = {}) {
  if (!id) return
  cerrarPeer(id, false)
}

async function alRecibirOffer(datos) {
  const { from, sdp, signal } = datos ?? {}
  const oferta = sdp ?? signal
  if (!from || !oferta) return

  const callStore = useCallStore()
  // Si no estamos en ninguna llamada, ignoramos ofertas viejas (#90)
  if (!callStore.groupId) return
  await asegurarStreamLocal(callStore)

  const peer = crearPeer(from, false)
  if (peer) {
    try {
      peer.signal(oferta)
    } catch (err) {
      console.warn('[webrtc] Error al procesar offer:', err)
    }
  }
}

function alRecibirAnswer(datos) {
  const { from, sdp, signal } = datos ?? {}
  const respuesta = sdp ?? signal
  if (!from || !respuesta) return

  const peer = peers.get(from)
  if (peer) {
    try {
      peer.signal(respuesta)
    } catch (err) {
      console.warn('[webrtc] Error al procesar answer:', err)
    }
  }
}

function alRecibirIce(datos) {
  const { from, candidate, signal } = datos ?? {}
  const cand = candidate !== undefined ? candidate : signal
  if (!from || !cand) return

  const peer = peers.get(from)
  if (peer) {
    try {
      peer.signal(cand.candidate ? cand : { candidate: cand })
    } catch (err) {
      console.warn('[webrtc] Error al procesar candidato ICE:', err)
    }
  }
}

function alRecibirHangup({ from } = {}) {
  if (!from) return
  cerrarPeer(from, false)
}

export function iniciarWebRTC() {
  if (activo) return
  activo = true

  socket.on('zone:entered', alEntrarEnZona)
  socket.on('server:callStart', alEntrarEnZona)
  socket.on('call:started', alEntrarEnZona)

  socket.on('zone:left', alSalirDeZona)
  socket.on('server:callEnd', alSalirDeZona)
  socket.on('call:ended', alSalirDeZona)

  socket.on('zone:member-joined', alUnirseMiembro)
  socket.on('zone:member-left', alSalirMiembro)
  socket.on('room:player-left', alSalirMiembro)

  socket.on('rtc:offer', alRecibirOffer)
  socket.on('rtc:answer', alRecibirAnswer)
  socket.on('rtc:ice-candidate', alRecibirIce)
  socket.on('rtc:hangup', alRecibirHangup)
}

export function detenerWebRTC() {
  if (!activo) return
  activo = false

  socket.off('zone:entered', alEntrarEnZona)
  socket.off('server:callStart', alEntrarEnZona)
  socket.off('call:started', alEntrarEnZona)

  socket.off('zone:left', alSalirDeZona)
  socket.off('server:callEnd', alSalirDeZona)
  socket.off('call:ended', alSalirDeZona)

  socket.off('zone:member-joined', alUnirseMiembro)
  socket.off('zone:member-left', alSalirMiembro)
  socket.off('room:player-left', alSalirMiembro)

  socket.off('rtc:offer', alRecibirOffer)
  socket.off('rtc:answer', alRecibirAnswer)
  socket.off('rtc:ice-candidate', alRecibirIce)
  socket.off('rtc:hangup', alRecibirHangup)

  cerrarTodasLasLlamadas(true)
}
