import { randomUUID } from 'node:crypto'

const calls = new Map()
const callDeUsuario = new Map()

export const RADIO_PROXIMIDAD = 80
const INTERVALO_RECALCULO_MS = 300
const ultimoRecalculo = new Map()

export const getCallOfUser = (socketId) => calls.get(callDeUsuario.get(socketId))

export function crearLlamada(type, roomId) {
  const id = randomUUID()
  calls.set(id, { id, type, roomId, members: new Set() })
  return id
}

export function joinCall(callId, socketId) {
  leaveCall(socketId)
  calls.get(callId)?.members.add(socketId)
  callDeUsuario.set(socketId, callId)
}

export function leaveCall(socketId) {
  const callId = callDeUsuario.get(socketId)
  if (!callId) return
  callDeUsuario.delete(socketId)
  const call = calls.get(callId)
  call?.members.delete(socketId)
  if (call?.members.size === 0) calls.delete(callId)
}

export function recalcularProximidad(room, ahora = Date.now()) {
  if (ahora - (ultimoRecalculo.get(room.id) ?? 0) < INTERVALO_RECALCULO_MS) return
  ultimoRecalculo.set(room.id, ahora)

  // Quien está en una zona (sala o intercom) no usa llamada de proximidad (#90)
  for (const j of room.players.values()) {
    if (j.groupId && getCallOfUser(j.id)?.type === 'proximity') {
      leaveCall(j.id)
      j.callId = null
    }
  }

  // La proximidad solo cuenta en los pasillos (jugadores sin zona)
  const jugadores = [...room.players.values()].filter((j) => typeof j.x === 'number' && !j.groupId)
  const porId = new Map(jugadores.map((j) => [j.id, j]))
  const rep = new Map(jugadores.map((j) => [j.id, j.id]))
  const raiz = (id) => (rep.get(id) === id ? id : (rep.set(id, raiz(rep.get(id))), rep.get(id)))

  for (let i = 0; i < jugadores.length; i++) {
    for (let j = i + 1; j < jugadores.length; j++) {
      const [a, b] = [jugadores[i], jugadores[j]]
      if (Math.hypot(a.x - b.x, a.y - b.y) <= RADIO_PROXIMIDAD) rep.set(raiz(a.id), raiz(b.id))
    }
  }

  const grupos = new Map()
  for (const j of jugadores) {
    const r = raiz(j.id)
    if (!grupos.has(r)) grupos.set(r, [])
    grupos.get(r).push(j.id)
  }

  for (const ids of grupos.values()) {
    if (ids.length < 2) {
      for (const id of ids) {
        if (getCallOfUser(id)?.type !== 'proximity') continue
        leaveCall(id)
        porId.get(id).callId = null
      }
      continue
    }
    const actual = getCallOfUser(ids[0])
    const callId = actual?.type === 'proximity' ? actual.id : crearLlamada('proximity', room.id)
    for (const id of ids) {
      if (callDeUsuario.get(id) !== callId) joinCall(callId, id)
      porId.get(id).callId = callId
    }
  }
}
