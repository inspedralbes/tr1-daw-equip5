
const TICK_MS = 1000
const DEFAULT_DURATION_SEC = 300
const DEFAULT_OXYGEN = 100
const BASE_O2_DRAIN_PER_SEC = 0.25
const AVERIA_O2_DRAIN_PER_SEC = 0.6

const BREAKDOWN_FIRST_DELAY_SEC = 15 // primera avería a los 15s de empezar
const BREAKDOWN_INTERVAL_MIN_SEC = 20 // intervalo mínimo entre averías
const BREAKDOWN_INTERVAL_MAX_SEC = 35 // intervalo máximo entre averías
const MAX_ACTIVE_BREAKDOWNS = 3

const SALAS_AVERIABLES = [
  { zoneId: 'reactor', nombre: 'Reactor', tipo: 'Sobrecarga térmica' },
  { zoneId: 'puente', nombre: 'Puente', tipo: 'Fallo de navegación' },
  { zoneId: 'soporte-vital', nombre: 'Soporte vital', tipo: 'Fuga de oxígeno' },
  { zoneId: 'motores', nombre: 'Motores', tipo: 'Pérdida de propulsión' },
  { zoneId: 'comunicaciones', nombre: 'Comunicaciones', tipo: 'Interferencia de antena' },
  { zoneId: 'enfermeria', nombre: 'Enfermería', tipo: 'Corte de suministro médico' },
]

const activeLoops = new Map()

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

export function initMissionState(room, options = {}) {
  room.mission = {
    status: 'playing', // 'playing' | 'won' | 'lost'
    timeRemaining: options.durationSec ?? DEFAULT_DURATION_SEC,
    oxygen: options.initialOxygen ?? DEFAULT_OXYGEN,
    averias: [], // [{ id, zoneId, nombre, tipo, createdAt }]
    nextBreakdownIn: options.firstBreakdownSec ?? BREAKDOWN_FIRST_DELAY_SEC,
    endReason: null,
    startedAt: Date.now(),
  }
  return room.mission
}


export function buildShipStatePayload(room) {
  const m = room.mission
  return {
    status: m.status,
    timeRemaining: m.timeRemaining,
    oxygen: Math.round(m.oxygen),
    oxygenExact: m.oxygen,
    averias: m.averias,
    averiasActivas: m.averias.length,
    ts: Date.now(),
  }
}


export function triggerRandomBreakdown(io, room) {
  const m = room?.mission
  if (!m || m.status !== 'playing') return null
  if (m.averias.length >= MAX_ACTIVE_BREAKDOWNS) return null

  const zonasOcupadas = new Set(m.averias.map((a) => a.zoneId))
  const disponibles = SALAS_AVERIABLES.filter((s) => !zonasOcupadas.has(s.zoneId))
  if (disponibles.length === 0) return null

  const elegida = disponibles[Math.floor(Math.random() * disponibles.length)]
  const averia = {
    id: `${elegida.zoneId}-${Date.now()}`,
    zoneId: elegida.zoneId,
    nombre: elegida.nombre,
    tipo: elegida.tipo,
    createdAt: Date.now(),
  }

  m.averias.push(averia)

  io.to(room.id).emit('server:breakdown', { averia })
  io.to(room.id).emit('server:shipState', buildShipStatePayload(room))

  return averia
}


export function resolveBreakdown(io, room, zoneId) {
  const m = room?.mission
  if (!m) return false

  const prevLen = m.averias.length
  m.averias = m.averias.filter((a) => a.zoneId !== zoneId)

  if (m.averias.length !== prevLen) {
    io.to(room.id).emit('server:shipState', buildShipStatePayload(room))
    return true
  }
  return false
}

export function startRoomLoop(io, room, onGameOver) {
  if (!room?.id) return
  stopRoomLoop(room.id)

  if (!room.mission || room.mission.status !== 'playing') {
    initMissionState(room)
  }

  io.to(room.id).emit('server:shipState', buildShipStatePayload(room))

  const intervalId = setInterval(() => {
    const mission = room.mission

    if (!mission || mission.status !== 'playing' || room.players.size === 0) {
      stopRoomLoop(room.id)
      return
    }

    mission.timeRemaining = Math.max(0, mission.timeRemaining - 1)

    mission.nextBreakdownIn -= 1
    if (mission.nextBreakdownIn <= 0) {
      triggerRandomBreakdown(io, room)
      mission.nextBreakdownIn = randomInt(
        BREAKDOWN_INTERVAL_MIN_SEC,
        BREAKDOWN_INTERVAL_MAX_SEC
      )
    }

    const drain =
      BASE_O2_DRAIN_PER_SEC + mission.averias.length * AVERIA_O2_DRAIN_PER_SEC
    mission.oxygen = Math.max(0, Number((mission.oxygen - drain).toFixed(2)))

    io.to(room.id).emit('server:shipState', buildShipStatePayload(room))

    if (mission.oxygen <= 0) {
      finishRoomLoop(io, room, 'lost', 'no_oxygen', onGameOver)
      return
    }

    if (mission.timeRemaining <= 0) {
      finishRoomLoop(io, room, 'lost', 'timeout', onGameOver)
    }
  }, TICK_MS)

  activeLoops.set(room.id, intervalId)
}

export function finishRoomLoop(io, room, status, reason, onGameOver) {
  stopRoomLoop(room?.id)
  if (!room?.mission) return

  room.mission.status = status
  room.mission.endReason = reason
  room.status = 'finished'

  const payload = {
    status,
    reason,
    timeRemaining: room.mission.timeRemaining,
    oxygen: Math.round(room.mission.oxygen),
  }

  io.to(room.id).emit('server:shipState', buildShipStatePayload(room))
  io.to(room.id).emit('game:ended', payload)

  if (typeof onGameOver === 'function') {
    onGameOver(room, payload)
  }
}

export function stopRoomLoop(roomId) {
  const intervalId = activeLoops.get(roomId)
  if (intervalId) {
    clearInterval(intervalId)
    activeLoops.delete(roomId)
  }
}