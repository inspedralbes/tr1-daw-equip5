// backend/src/state/gameLoop.js

const TICK_MS = 1000 // 1 tick por segundo
const DEFAULT_DURATION_SEC = 300 // 5 minutos de misión
const DEFAULT_OXYGEN = 100 // 100% de oxígeno inicial
const BASE_O2_DRAIN_PER_SEC = 0.25 // Consumo base por segundo (~400s si no hay averías)
const AVERIA_O2_DRAIN_PER_SEC = 0.6 // Consumo extra por cada avería sin reparar

// Mapa de intervalos activos por roomId: Map<string, NodeJS.Timeout>
const activeLoops = new Map()


export function initMissionState(room, options = {}) {
  room.mission = {
    status: 'playing', // 'playing' | 'won' | 'lost'
    timeRemaining: options.durationSec ?? DEFAULT_DURATION_SEC,
    oxygen: options.initialOxygen ?? DEFAULT_OXYGEN,
    averiasActivas: options.averiasActivas ?? 0,
    endReason: null, // 'timeout' | 'no_oxygen' | 'completed' | 'aborted'
    startedAt: Date.now(),
  }
  return room.mission
}


export function startRoomLoop(io, room, onGameOver) {
  if (!room?.id) return

  stopRoomLoop(room.id)

  if (!room.mission || room.mission.status !== 'playing') {
    initMissionState(room)
  }

  io.to(room.id).emit('game:tick', buildTickPayload(room))

  const intervalId = setInterval(() => {
    const mission = room.mission

    if (!mission || mission.status !== 'playing' || room.players.size === 0) {
      stopRoomLoop(room.id)
      return
    }

    mission.timeRemaining = Math.max(0, mission.timeRemaining - 1)

    const averias = Number(mission.averiasActivas) || 0
    const drain = BASE_O2_DRAIN_PER_SEC + averias * AVERIA_O2_DRAIN_PER_SEC
    mission.oxygen = Math.max(0, Number((mission.oxygen - drain).toFixed(2)))

    io.to(room.id).emit('game:tick', buildTickPayload(room))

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
    status, // 'won' | 'lost'
    reason, // 'completed' | 'no_oxygen' | 'timeout'
    timeRemaining: room.mission.timeRemaining,
    oxygen: Math.round(room.mission.oxygen),
  }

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


export function buildTickPayload(room) {
  const m = room.mission
  return {
    timeRemaining: m.timeRemaining,
    oxygen: Math.round(m.oxygen), 
    oxygenExact: m.oxygen,
    averiasActivas: m.averiasActivas,
    status: m.status,
  }
}