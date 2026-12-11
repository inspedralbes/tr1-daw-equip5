import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { initStats, registrarAveria, registrarIntentoReparacion, registrarLecturaManual, registrarCambioOperador, finalizeStats } from './stats.js'
import { guardarPartida } from '../db/statsRepository.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const manualesPath = path.join(__dirname, '../maps/averias-manuales.json')
const MANUALES_DATA = JSON.parse(fs.readFileSync(manualesPath, 'utf-8'))
const CATALOGO_AVERIAS = MANUALES_DATA.averias || []

const TICK_MS = 1000
const SURVIVAL_TIME_SEC = 300 // 5 MINUTOS PARA GANAR
const MAX_INTEGRITY = 100
const BASE_INTEGRITY_DRAIN = 0.15

const BREAKDOWN_FIRST_DELAY_SEC = 10
const BREAKDOWN_INTERVAL_MIN_SEC = 15
const BREAKDOWN_INTERVAL_MAX_SEC = 25

const activeLoops = new Map()

function randomInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min }
function shuffle(arr) { const copy = [...arr]; for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[copy[i], copy[j]] = [copy[j], copy[i]] } return copy }

function generarConfigAleatoria(plantilla) {
  const base = JSON.parse(JSON.stringify(plantilla.config || {}))
  const nombreSala = plantilla.sala

  if (plantilla.mecanica === 'cables') return { secretConfig: base, publicConfig: { colores: base.colores }, textoManual: `[AUTO] Reconexión visual de cables requerida en ${nombreSala}` }
  if (plantilla.mecanica === 'codigo-numerico') {
    const len = base.longitud || 4
    const pin = Array.from({ length: len }, () => randomInt(0, 9)).join('')
    return { secretConfig: { ...base, codigoCorrecto: pin }, publicConfig: { longitud: len }, textoManual: `PIN autorización ${nombreSala}: ${pin}` }
  }
  if (plantilla.mecanica === 'secuencia-botones') {
    const orden = shuffle(base.opciones || [])
    return { secretConfig: { ...base, secuenciaCorrecta: orden }, publicConfig: { opciones: base.opciones }, textoManual: `Orden de reinicio ${nombreSala}: ${orden.join(' -> ')}` }
  }
  if (plantilla.mecanica === 'interruptores') {
    const estadoCorrecto = {}; const detalles = []
    for (const nombre of base.interruptores || []) { const val = Math.random() >= 0.5; estadoCorrecto[nombre] = val; detalles.push(`${nombre}:${val ? 'ON' : 'OFF'}`) }
    return { secretConfig: { ...base, estadoCorrecto }, publicConfig: { interruptores: base.interruptores }, textoManual: `Palancas en ${nombreSala}: ${detalles.join(' | ')}` }
  }
  if (plantilla.mecanica === 'sliders') {
    const controlesConObjetivo = (base.controles || []).map((c) => { const obj = randomInt(Math.ceil(c.min / 5), Math.floor(c.max / 5)) * 5; return { ...c, objetivo: obj } })
    const detalles = controlesConObjetivo.map((c) => `${c.etiqueta}:${c.objetivo}`)
    return { secretConfig: { ...base, controles: controlesConObjetivo }, publicConfig: { controles: controlesConObjetivo.map(({ id, etiqueta, min, max }) => ({ id, etiqueta, min, max })) }, textoManual: `Calibración ${nombreSala}: ${detalles.join(' | ')}` }
  }
  if (plantilla.mecanica === 'diales') {
    const diales = base.diales || ['Dial A', 'Dial B', 'Dial C']
    const correctos = diales.map(() => randomInt(0, 3) * 90)
    const det = diales.map((d, i) => `${d}=${correctos[i]}º`)
    return { secretConfig: { correctos }, publicConfig: { diales }, textoManual: `Diales en ${nombreSala}: ${det.join(', ')}` }
  }
  if (plantilla.mecanica === 'patron') {
    const indices = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, 4).sort()
    return { secretConfig: { indicesCorrectos: indices }, publicConfig: { celdas: 9 }, textoManual: `Matriz en ${nombreSala}. Nodos activos: ${indices.map(i => i + 1).join(', ')}` }
  }
  if (plantilla.mecanica === 'simbolos') {
    const todos = ['Δ', 'Ψ', 'Ω', 'Σ', 'Φ', 'Θ', 'Λ', 'Γ']
    const correctos = shuffle(todos).slice(0, 3)

    const remaining = todos.filter(sym => !correctos.includes(sym))
    const wrongOptions = shuffle(remaining).slice(0, 3)
    const opcionesFinales = shuffle([...correctos, ...wrongOptions])

    return {
      secretConfig: { correctos },
      publicConfig: { opciones: opcionesFinales },
      textoManual: `Runas en ${nombreSala}: ${correctos.join(' -> ')}`
    }
  }
  return { secretConfig: base, publicConfig: base, textoManual: null }
}

export function initMissionState(room, options = {}) {
  room.mission = {
    status: 'playing',
    timeRemaining: options.durationSec ?? SURVIVAL_TIME_SEC,
    integrity: MAX_INTEGRITY, // Empieza al 100%
    averias: [],
    manualLog: [],
    operador: null, // Solo puede haber un operador a la vez
    swapRequest: null,
    nextBreakdownIn: options.firstBreakdownSec ?? BREAKDOWN_FIRST_DELAY_SEC,
    endReason: null,
    startedAt: Date.now(),
  }
  initStats(room)
  return room.mission
}

export function buildShipStatePayload(room) {
  const m = room.mission
  return {
    status: m.status,
    timeRemaining: m.timeRemaining,
    integrity: Math.round(m.integrity),
    integrityExact: m.integrity,
    averias: m.averias.map((a) => ({ id: a.id, zoneId: a.zoneId, nombre: a.nombre, tipo: a.tipo, mecanica: a.mecanica, createdAt: a.createdAt })),
    averiasActivas: m.averias.length,
    operador: m.operador,
    swapRequest: m.swapRequest,
    ts: Date.now(),
  }
}

export function buildPanelPayload(averia) {
  if (!averia) return null;

  return {
    id: averia.id,
    zoneId: averia.zoneId,
    sala: averia.nombre,
    titulo: averia.tipo,
    mecanica: averia.mecanica,
    descripcion: averia.descripcion,
    config: averia.publicConfig || {},
    lockedForUser: false,
    lockReason: null,
  };
}

export function getBreakdownInZone(room, zoneId) {
  return room?.mission?.averias?.find((a) => a.zoneId === zoneId) ?? null
}

export function readManualNote(io, room, playerId) {
  const m = room?.mission
  if (!m) return { ok: false, message: 'Misión no activa.' }

  if (m.operador && m.operador !== playerId) {
    return { ok: false, message: 'La consola ya está siendo usada.' }
  }

  m.operador = playerId
  registrarCambioOperador(room, playerId)
  registrarLecturaManual(room, playerId)
  io.to(room.id).emit('server:shipState', buildShipStatePayload(room))
  return { ok: true, log: m.manualLog }
}

export function triggerRandomBreakdown(io, room) {
  const m = room?.mission
  if (!m || m.status !== 'playing') return null

  // LÍMITE EXACTO: Jugadores - 1 (con un mínimo de 1 para que el juego no se pare si estás solo probando)
  const activePlayers = Math.max(1, room.players.size)
  const maxActiveBreakdowns = Math.max(1, activePlayers - 1)

  if (m.averias.length >= maxActiveBreakdowns) return null

  const zonasOcupadas = new Set(m.averias.map((a) => a.zoneId))
  const disponibles = CATALOGO_AVERIAS.filter((a) => !zonasOcupadas.has(a.zoneId))
  if (disponibles.length === 0) return null

  const plantilla = disponibles[Math.floor(Math.random() * disponibles.length)]
  const { secretConfig, publicConfig, textoManual } = generarConfigAleatoria(plantilla)

  const averia = {
    id: `${plantilla.id}-${Date.now()}`,
    templateId: plantilla.id, zoneId: plantilla.zoneId, nombre: plantilla.sala, tipo: plantilla.titulo, mecanica: plantilla.mecanica, descripcion: plantilla.descripcion, textoManual,
    drenajeOxigenoExtra: plantilla.drenajeOxigenoExtra ?? 0.35,
    config: secretConfig, publicConfig, createdAt: Date.now(),
  }

  m.averias.push(averia)
  registrarAveria(room, averia)

  m.manualLog.unshift({
    id: averia.id, sala: averia.nombre, titulo: averia.tipo, instrucciones: averia.textoManual, resolved: false, timestamp: Date.now()
  })

  io.to(room.id).emit('server:breakdown', { averia: { id: averia.id, zoneId: averia.zoneId, nombre: averia.nombre, tipo: averia.tipo, createdAt: averia.createdAt } })
  io.to(room.id).emit('server:shipState', buildShipStatePayload(room))

  if (m.operador) io.to(m.operador).emit('server:manualUpdate', m.manualLog)

  return averia
}

export function validateRepairAttempt(io, room, playerId, zoneId, respuesta) {
  const m = room?.mission
  const averia = getBreakdownInZone(room, zoneId)
  if (!averia) return { ok: false, message: 'No hay ninguna avería activa en esta sala.' }

  let resuelta = false
  const cfg = averia.config

  switch (averia.mecanica) {
    case 'cables': { resuelta = Object.entries(cfg.conexionesCorrectas || {}).every(([izq, der]) => respuesta?.[izq] === der); break }
    case 'secuencia-botones': { resuelta = Array.isArray(respuesta) && respuesta.length === (cfg.secuenciaCorrecta?.length || 0) && cfg.secuenciaCorrecta.every((paso, idx) => respuesta[idx] === paso); break }
    case 'codigo-numerico': { resuelta = String(respuesta ?? '').trim() === String(cfg.codigoCorrecto); break }
    case 'interruptores': { resuelta = Object.entries(cfg.estadoCorrecto || {}).every(([nombre, valor]) => Boolean(respuesta?.[nombre]) === Boolean(valor)); break }
    case 'sliders': { resuelta = (cfg.controles || []).every((c) => { const val = Number(respuesta?.[c.id]); return Number.isFinite(val) && Math.abs(val - c.objetivo) <= (c.tolerancia ?? 3) }); break }
    case 'diales': { resuelta = Array.isArray(respuesta) && (cfg.correctos || []).every((ang, idx) => respuesta[idx] % 360 === ang % 360); break }
    case 'patron': { const esp = cfg.indicesCorrectos || []; resuelta = Array.isArray(respuesta) && respuesta.length === esp.length && esp.every(i => respuesta.includes(i)); break }
    case 'simbolos': { const esp = cfg.correctos || []; resuelta = Array.isArray(respuesta) && respuesta.length === esp.length && esp.every((sym, idx) => respuesta[idx] === sym); break }
  }

  registrarIntentoReparacion(room, averia.id, playerId, resuelta)

  if (!resuelta) return { ok: false, message: 'Error crítico. Parámetros incorrectos.' }

  if (room.stats && room.stats.averias) {
    const averiaGuardada = room.stats.averias.get(averia.id)
    if (averiaGuardada) {
      averiaGuardada.resueltaPorId = playerId
      averiaGuardada.resueltaAt = Date.now()
      averiaGuardada.tiempoResolucionSeg = Math.round((averiaGuardada.resueltaAt - averiaGuardada.creadaAt) / 1000)
    }
  }

  m.averias = m.averias.filter((a) => a.id !== averia.id)
  const logItem = m.manualLog.find(l => l.id === averia.id)
  if (logItem) logItem.resolved = true

  io.to(room.id).emit('server:shipState', buildShipStatePayload(room))
  io.to(room.id).emit('server:breakdownResolved', { zoneId: averia.zoneId, nombre: averia.nombre })
  if (m.operador) io.to(m.operador).emit('server:manualUpdate', m.manualLog)

  return { ok: true, message: `${averia.nombre} reparado correctamente.` }
}

export function startRoomLoop(io, room, onGameOver) {
  if (!room?.id) return
  stopRoomLoop(room.id)
  if (!room.mission || room.mission.status !== 'playing') initMissionState(room)

  io.to(room.id).emit('server:shipState', buildShipStatePayload(room))

  const intervalId = setInterval(() => {
    const mission = room.mission
    if (!mission || mission.status !== 'playing' || room.players.size === 0) return stopRoomLoop(room.id)

    mission.timeRemaining = Math.max(0, mission.timeRemaining - 1)

    // CONDICIÓN DE VICTORIA: Si aguantan 5 minutos
    if (mission.timeRemaining <= 0) {
      return finishRoomLoop(io, room, 'won', 'survived', onGameOver)
    }

    mission.nextBreakdownIn -= 1
    if (mission.nextBreakdownIn <= 0) {
      triggerRandomBreakdown(io, room)
      mission.nextBreakdownIn = randomInt(BREAKDOWN_INTERVAL_MIN_SEC, BREAKDOWN_INTERVAL_MAX_SEC)
    }

    let drain = 0
    if (mission.averias.length > 0) {
      const extraDrain = mission.averias.reduce((acc, a) => {
        const secs = (Date.now() - a.createdAt) / 1000
        const multiplier = 1 + Math.floor(secs / 45) * 0.10
        return acc + ((a.drenajeOxigenoExtra || 0.15) * multiplier)
      }, 0)

      const caosMultiplier = 1 + (mission.averias.length * 0.05)
      drain = (0.05 + extraDrain) * caosMultiplier
    }

    mission.integrity = Math.max(0, Number((mission.integrity - drain).toFixed(2)))

    io.to(room.id).emit('server:shipState', buildShipStatePayload(room))

    if (mission.integrity <= 0) return finishRoomLoop(io, room, 'lost', 'ship_destroyed', onGameOver)
  }, TICK_MS)

  activeLoops.set(room.id, intervalId)
}
function serializarStats(stats) {
  if (!stats) return null

  return {
    roomId: stats.roomId,
    mapId: stats.mapId,
    iniciadaAt: stats.iniciadaAt,
    finalizadaAt: stats.finalizadaAt,
    duracionSeg: stats.duracionSeg,
    resultado: stats.resultado,
    motivo: stats.motivo,
    integridadFinal: stats.integridadFinal,

    jugadores: Array.from(stats.jugadores, ([playerId, jugador]) => ({
      playerId,
      ...jugador,
    })),

    averias: Array.from(stats.averias, ([averiaId, averia]) => ({
      averiaId,
      ...averia,
    })),

    intentos: stats.intentos,
  }
}
export function finishRoomLoop(io, room, status, reason, onGameOver) {
  stopRoomLoop(room?.id)

  if (!room?.mission) return

  room.mission.status = status
  room.mission.endReason = reason
  room.status = 'finished'

  const stats = finalizeStats(
    room,
    status,
    reason,
    room.mission.integrity
  )

  const payload = {
    status,
    reason,
    timeRemaining: room.mission.timeRemaining,
    elapsedSeconds: Math.floor(
      (Date.now() - room.mission.startedAt) / 1000
    ),
    integrity: Math.round(room.mission.integrity),
    stats: serializarStats(stats),
  }

  io.to(room.id).emit('server:shipState', buildShipStatePayload(room))

  io.to(room.id).emit('server:gameOver', payload)

  io.to(room.id).emit('game:ended', payload)

  guardarPartida(stats)
    .then(id => console.log(`[BD] Partida guardada con éxito (ID: ${id})`))
    .catch(err => console.error('[BD] Error al guardar la partida:', err))

  if (typeof onGameOver === 'function') {
    onGameOver(room, payload, stats)
  }
}

export function stopRoomLoop(roomId) {
  const intervalId = activeLoops.get(roomId); if (intervalId) { clearInterval(intervalId); activeLoops.delete(roomId) }
}