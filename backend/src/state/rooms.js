import { randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { registrarFinOperador } from './stats.js'

const dir = new URL('../maps/', import.meta.url)

const maps = new Map()   // mapId  -> JSON del mapa (plantilla: zones, spawn, mida...)
const rooms = new Map()  // roomId -> sala (instància d'un mapa amb els seus jugadors)

// socket.id -> roomId: en quina nau és cada jugador, per no poder-ne tenir dues alhora
const jugadorEnNave = new Map()

export const MAX_ROOMS = 20
export const MIN_PLAYERS = 2 // calen com a mínim 2 tripulants per poder enlairar
export const MISSION_DURATION_MS = 10 * 60 * 1000 // duración de la misión (ajustable)
export const INITIAL_OXYGEN = 100                 // oxígeno con el que empieza la nave

function newRoom({ id, name, mapId, maxPlayers, permanent }) {
  const map = maps.get(mapId)
  return {
    id,
    name,
    mapId,
    maxPlayers,
    permanent,
    capitanId: null,
    enMision: false,
    endsAt: null,
    ship: null,
    players: new Map(),
    objects: new Map((map?.objects ?? []).map((o) => [o.id, structuredClone(o)])),
    introSkips: new Set()
  }
}

// una sala fantasma con id/name/maxPlayers undefined.
for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const map = JSON.parse(readFileSync(new URL(file, dir), 'utf-8'))
  if (!map.id) continue
  maps.set(map.id, map)
  rooms.set(
    map.id,
    newRoom({ id: map.id, name: map.name, mapId: map.id, maxPlayers: map.maxPlayers, permanent: true })
  )
}

// ---------- consultes ----------
export const getRoom = (id) => rooms.get(id)
export const getRooms = () => rooms.values()
export const getMap = (mapId) => maps.get(mapId)
// jugadorEnNave.get() devuelve undefined si el socket no está en ninguna sala,
// y rooms.get(undefined) NO es undefined si alguna sala llegó a registrarse
// con id undefined (ver filtro de arriba): por eso se comprueba con has().
export const getRoomOfPlayer = (socketId) =>
  jugadorEnNave.has(socketId) ? rooms.get(jugadorEnNave.get(socketId)) : undefined

// Els jugadors es guarden com a Map (per poder afegir/treure per socket.id),
// però Socket.IO no sap enviar un Map: per això es converteix a array aquí.
export const summarize = (room) => ({
  id: room.id,
  name: room.name,
  mapId: room.mapId,
  maxPlayers: room.maxPlayers,
  capitanId: room.capitanId,
  enMision: room.enMision,
  jugadores: Array.from(room.players.values())
})

export const listRooms = () => [...rooms.values()].map(summarize)

// ---------- jugadors ----------
// Retorna { room } o { error: <codi> }
export function joinRoom(roomId, usuario) {
  const room = rooms.get(roomId)
  if (!room) return { error: 'ROOM_NOT_FOUND' }
  if (room.enMision) return { error: 'ROOM_IN_MISSION' }
  if (room.players.size >= room.maxPlayers) return { error: 'ROOM_FULL' }
  if (jugadorEnNave.has(usuario.id)) return { error: 'ALREADY_IN_ROOM' }

  room.players.set(usuario.id, {
    id: usuario.id,
    name: usuario.name,
    color: usuario.color,
    ready: false,
    media: { audio: true, video: true } // micro y cámara encendidos
  })
  jugadorEnNave.set(usuario.id, roomId)

  // El primer que entra (el que crea la nau, o qui sigui a la sala per defecte) és el capità
  if (!room.capitanId) room.capitanId = usuario.id

  return { room }
}

// Actualiza el estado de micro/cámara del jugador.
// Retorna { room, player, changed } o { error: <codi> }. `changed` és false si no canvia res.
export function setMedia(socketId, datos) {
  const room = getRoomOfPlayer(socketId)
  const jugador = room?.players.get(socketId)
  if (!jugador) return { error: 'NOT_IN_ROOM' }
  if (typeof datos?.audio !== 'boolean' || typeof datos?.video !== 'boolean') {
    return { error: 'INVALID_PAYLOAD' }
  }

  const changed = jugador.media.audio !== datos.audio || jugador.media.video !== datos.video
  jugador.media = { audio: datos.audio, video: datos.video }
  return { room, player: jugador, changed }
}

// Registra el vot de saltar el vídeo d'introducció. Retorna { room, count, total }
// o { error: <codi> }. `count` ja inclou aquest vot.
export function votarSaltarIntro(socketId) {
  const room = getRoomOfPlayer(socketId)
  if (!room) return { error: 'NOT_IN_ROOM' }
  if (!room.enMision) return { error: 'ROOM_NOT_IN_MISSION' }

  room.introSkips.add(socketId)
  return { room, count: room.introSkips.size, total: room.players.size }
}

// Treu el jugador de la seva nau actual (si n'hi ha una). Retorna el roomId
// del que ha sortit, o null si no estava enlloc.
export function leaveRoom(socketId) {
  const roomId = jugadorEnNave.get(socketId)
  if (!roomId) return null

  jugadorEnNave.delete(socketId)

  const room = rooms.get(roomId)
  if (!room) return roomId // per seguretat: índex apuntava a una sala que ja no existeix

  const eraCapitan = room.capitanId === socketId

  // Liberar el puesto de operador si abandona la nave.
  if (room.mission?.operador === socketId) {
    registrarFinOperador(room)
    room.mission.operador = null
    room.mission.swapRequest = null
  }
  // Cancelar la solicitud si quien la hizo abandona la nave.
  if (room.mission?.swapRequest?.fromId === socketId) {
    room.mission.swapRequest = null
  }

  room.players.delete(socketId)
  room.introSkips.delete(socketId)

  if (room.players.size === 0) {
    // Limpiar los datos de la partida anterior
    room.capitanId = null
    room.enMision = false
    room.endsAt = null
    room.ship = null
    room.mission = null
    room.stats = null
    delete room.status

    // Reiniciar los votos de introducción
    room.introSkips = new Set()

    // Restaurar los objetos originales del mapa
    const map = maps.get(room.mapId)
    room.objects = new Map(
      (map?.objects ?? []).map((o) => [o.id, structuredClone(o)])
    )

    deleteRoomIfEmpty(roomId)
  } else if (eraCapitan) {
    room.capitanId = room.players.keys().next().value
  }

  return roomId
}

export function setReady(socketId, ready) {
  const room = getRoomOfPlayer(socketId)
  const jugador = room?.players.get(socketId)
  if (!jugador) return
  jugador.ready = Boolean(ready)
}

// Retorna { room } o { error: <codi> }
export function startGame(socketId) {
  const room = getRoomOfPlayer(socketId)
  if (!room) return { error: 'NOT_IN_ROOM' }
  if (room.capitanId !== socketId) return { error: 'NOT_CAPTAIN' }
  if (room.enMision) return { error: 'ROOM_IN_MISSION' }
  if (room.players.size < MIN_PLAYERS) return { error: 'NOT_ENOUGH_PLAYERS' }

  const todosListos = [...room.players.values()].every((j) => j.ready)
  if (!todosListos) return { error: 'NOT_EVERYONE_READY' }

  room.enMision = true
  room.endsAt = Date.now() + MISSION_DURATION_MS
  room.ship = { oxygen: INITIAL_OXYGEN }
  room.introSkips = new Set()
  return { room }
}

// Payload de 'game:started' (doc/protocol.md §3.0)
export const gameStartedPayload = (room) => ({
  roomId: room.id,
  endsAt: room.endsAt,
  serverTime: Date.now(),
  ship: { ...room.ship }
})

// Deja la nave lista para jugar otra partida con la misma tripulación (revancha).
// El capitán se mantiene; todos pasan a "no listo" y sin posición en el mapa.
export function resetRoomForRematch(room) {
  room.enMision = false
  room.endsAt = null
  room.ship = null
  room.mission = null
  room.stats = null
  delete room.status
  room.introSkips = new Set()

  const map = maps.get(room.mapId)
  room.objects = new Map((map?.objects ?? []).map((o) => [o.id, structuredClone(o)]))

  for (const jugador of room.players.values()) {
    jugador.ready = false
    delete jugador.x
    delete jugador.y
    delete jugador.dir
    delete jugador.anim
    jugador.zoneId = null
    jugador.groupId = null
    jugador.callId = null
  }
}

// ---------- crear / esborrar sales ----------
// Retorna { room } o { error: <codi del protocol> }
export function createRoom({ name, mapId, maxPlayers }) {
  const map = maps.get(mapId)
  if (!map) return { error: 'MAP_NOT_FOUND' }
  if (rooms.size >= MAX_ROOMS) return { error: 'TOO_MANY_ROOMS' }

  const lower = name.toLowerCase()
  if ([...rooms.values()].some((r) => r.name.toLowerCase() === lower)) {
    return { error: 'ROOM_NAME_TAKEN' }
  }

  const id = `${mapId}-${randomUUID().slice(0, 8)}`
  const max = Math.min(Math.max(maxPlayers ?? map.maxPlayers, 2), map.maxPlayers)
  const room = newRoom({ id, name, mapId, maxPlayers: max, permanent: false })
  rooms.set(id, room)
  return { room }
}

export function deleteRoomIfEmpty(id) {
  const room = rooms.get(id)
  if (!room || room.permanent || room.players.size > 0) return false
  return rooms.delete(id)
}
