import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const manualesPath = path.join(__dirname, '../maps/averias-manuales.json')
const MANUALES_DATA = JSON.parse(fs.readFileSync(manualesPath, 'utf-8'))
const CATALOGO_AVERIAS = MANUALES_DATA.averias || []
const MANUAL_SPAWNS = MANUALES_DATA.manualSpawns || {}

const TICK_MS = 1000
const DEFAULT_DURATION_SEC = 300
const DEFAULT_OXYGEN = 100
const BASE_O2_DRAIN_PER_SEC = 0.2

const BREAKDOWN_FIRST_DELAY_SEC = 12
const BREAKDOWN_INTERVAL_MIN_SEC = 22
const BREAKDOWN_INTERVAL_MAX_SEC = 35
const MAX_ACTIVE_BREAKDOWNS = 3

const NOMBRES_SALA = {
  reactor: 'Reactor',
  puente: 'Puente',
  'soporte-vital': 'Soporte vital',
  motores: 'Motores',
  comunicaciones: 'Comunicaciones',
  enfermeria: 'Enfermería',
}

const activeLoops = new Map()

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function shuffle(arr) {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}


function generarConfigAleatoria(plantilla) {
  const base = JSON.parse(JSON.stringify(plantilla.config || {}))

  if (plantilla.mecanica === 'cables') {
    return {
      secretConfig: base,
      publicConfig: { colores: base.colores },
      textoManual: null,
    }
  }

  if (plantilla.mecanica === 'codigo-numerico') {
    const len = base.longitud || 4
    const pin = Array.from({ length: len }, () => randomInt(0, 9)).join('')
    return {
      secretConfig: { ...base, codigoCorrecto: pin },
      publicConfig: { longitud: len },
      textoManual: `Código de autorización para ${plantilla.sala}: ${pin}`,
    }
  }

  if (plantilla.mecanica === 'secuencia-botones') {
    const orden = shuffle(base.opciones || [])
    return {
      secretConfig: { ...base, secuenciaCorrecta: orden },
      publicConfig: { opciones: base.opciones },
      textoManual: `Secuencia de reinicio en ${plantilla.sala}: ${orden.join(' -> ')}`,
    }
  }

  if (plantilla.mecanica === 'interruptores') {
    const estadoCorrecto = {}
    const detalles = []
    for (const nombre of base.interruptores || []) {
      const val = Math.random() >= 0.5
      estadoCorrecto[nombre] = val
      detalles.push(`${nombre}: ${val ? 'ON' : 'OFF'}`)
    }
    return {
      secretConfig: { ...base, estadoCorrecto },
      publicConfig: { interruptores: base.interruptores },
      textoManual: `Posición de palancas en ${plantilla.sala} — ${detalles.join(' | ')}`,
    }
  }

  if (plantilla.mecanica === 'sliders') {
    const controlesConObjetivo = (base.controles || []).map((c) => {
      const minStep = Math.ceil(c.min / 5)
      const maxStep = Math.floor(c.max / 5)
      const objetivo = randomInt(minStep, maxStep) * 5
      return { ...c, objetivo }
    })
    const detalles = controlesConObjetivo.map((c) => `${c.etiqueta}: ${c.objetivo}`)
    return {
      secretConfig: { ...base, controles: controlesConObjetivo },
      publicConfig: {
        controles: controlesConObjetivo.map(({ id, etiqueta, min, max }) => ({
          id,
          etiqueta,
          min,
          max,
        })),
      },
      textoManual: `Calibración de ${plantilla.sala} — ${detalles.join(' | ')}`,
    }
  }

  return { secretConfig: base, publicConfig: base, textoManual: null }
}


function elegirSpawnManual(averiaZoneId, averiasActivas) {
  const spawnsOcupados = new Set(
    averiasActivas.map((a) => a.manualNote?.spawnId).filter(Boolean)
  )

  const salasCandidatas = Object.keys(MANUAL_SPAWNS).filter(
    (z) => z !== averiaZoneId
  )
  const candidatos = []

  for (const zId of salasCandidatas) {
    for (const punto of MANUAL_SPAWNS[zId] || []) {
      if (!spawnsOcupados.has(punto.id)) {
        candidatos.push({
          spawnId: punto.id,
          zoneId: zId,
          salaNombre: NOMBRES_SALA[zId] || zId,
          x: punto.x,
          y: punto.y,
          label: punto.label,
        })
      }
    }
  }

  if (candidatos.length === 0) return null
  return candidatos[Math.floor(Math.random() * candidatos.length)]
}

export function initMissionState(room, options = {}) {
  room.mission = {
    status: 'playing',
    timeRemaining: options.durationSec ?? DEFAULT_DURATION_SEC,
    oxygen: options.initialOxygen ?? DEFAULT_OXYGEN,
    averias: [],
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
    averias: m.averias.map((a) => ({
      id: a.id,
      zoneId: a.zoneId,
      nombre: a.nombre,
      tipo: a.tipo,
      mecanica: a.mecanica,
      requiresManual: a.mecanica !== 'cables',
      manualNote: a.manualNote, // { spawnId, zoneId, salaNombre, x, y, label }
      readers: [...a.readers], // IDs de los jugadores que ya leyeron la nota y tienen bloqueo
      createdAt: a.createdAt,
    })),
    averiasActivas: m.averias.length,
    ts: Date.now(),
  }
}

export function buildPanelPayload(averia, playerId = null) {
  if (!averia) return null
  const isBlocked = playerId ? averia.readers.has(playerId) : false

  return {
    id: averia.id,
    zoneId: averia.zoneId,
    sala: averia.nombre,
    titulo: averia.tipo,
    mecanica: averia.mecanica,
    descripcion: averia.descripcion,
    config: averia.publicConfig,
    lockedForUser: isBlocked,
    lockReason: isBlocked
      ? 'Has leído el manual técnico de esta avería. Pide ayuda a un compañero y guíale por videollamada o chat para que la repare.'
      : null,
  }
}

export function getBreakdownInZone(room, zoneId) {
  return room?.mission?.averias?.find((a) => a.zoneId === zoneId) ?? null
}


export function readManualNote(io, room, playerId, noteSpawnId) {
  const m = room?.mission
  if (!m) return { ok: false, message: 'Misión no activa.' }

  const averia = m.averias.find((a) => a.manualNote?.spawnId === noteSpawnId)
  if (!averia) {
    return { ok: false, message: 'Este manual ya no está activo.' }
  }

  averia.readers.add(playerId)

  io.to(room.id).emit('server:shipState', buildShipStatePayload(room))

  return {
    ok: true,
    note: {
      spawnId: noteSpawnId,
      averiaId: averia.id,
      salaAfectada: averia.nombre,
      tituloAveria: averia.tipo,
      instrucciones: averia.textoManual,
    },
  }
}

export function triggerRandomBreakdown(io, room) {
  const m = room?.mission
  if (!m || m.status !== 'playing') return null
  if (m.averias.length >= MAX_ACTIVE_BREAKDOWNS) return null

  const zonasOcupadas = new Set(m.averias.map((a) => a.zoneId))
  const disponibles = CATALOGO_AVERIAS.filter((a) => !zonasOcupadas.has(a.zoneId))
  if (disponibles.length === 0) return null

  const plantilla = disponibles[Math.floor(Math.random() * disponibles.length)]
  const { secretConfig, publicConfig, textoManual } = generarConfigAleatoria(plantilla)
  const manualNote =
    plantilla.mecanica === 'cables' ? null : elegirSpawnManual(plantilla.zoneId, m.averias)

  const averia = {
    id: `${plantilla.id}-${Date.now()}`,
    templateId: plantilla.id,
    zoneId: plantilla.zoneId,
    nombre: plantilla.sala,
    tipo: plantilla.titulo,
    mecanica: plantilla.mecanica,
    descripcion: plantilla.descripcion,
    textoManual,
    manualNote,
    readers: new Set(),
    drenajeOxigenoExtra: plantilla.drenajeOxigenoExtra ?? 0.35,
    config: secretConfig,
    publicConfig,
    createdAt: Date.now(),
  }

  m.averias.push(averia)

  io.to(room.id).emit('server:breakdown', {
    averia: {
      id: averia.id,
      zoneId: averia.zoneId,
      nombre: averia.nombre,
      tipo: averia.tipo,
      manualNote: averia.manualNote,
      createdAt: averia.createdAt,
    },
  })
  io.to(room.id).emit('server:shipState', buildShipStatePayload(room))

  for (const [playerSocketId, player] of room.players.entries()) {
    if (player.zoneId === averia.zoneId) {
      io.to(playerSocketId).emit(
        'server:panelData',
        buildPanelPayload(averia, playerSocketId)
      )
    }
  }

  return averia
}

export function validateRepairAttempt(io, room, playerId, zoneId, respuesta) {
  const averia = getBreakdownInZone(room, zoneId)
  if (!averia) return { ok: false, message: 'No hay ninguna avería activa en esta sala.' }

  if (averia.readers.has(playerId)) {
    return {
      ok: false,
      message: 'Acceso denegado: ya consultaste el manual. Guía a un compañero para que lo repare.',
    }
  }

  let resuelta = false
  const cfg = averia.config

  switch (averia.mecanica) {
    case 'cables': {
      const esperadas = cfg.conexionesCorrectas || {}
      resuelta = Object.entries(esperadas).every(
        ([izq, der]) => respuesta?.[izq] === der
      )
      break
    }
    case 'secuencia-botones': {
      const esperada = cfg.secuenciaCorrecta || []
      resuelta =
        Array.isArray(respuesta) &&
        respuesta.length === esperada.length &&
        esperada.every((paso, idx) => respuesta[idx] === paso)
      break
    }
    case 'codigo-numerico': {
      resuelta = String(respuesta ?? '').trim() === String(cfg.codigoCorrecto)
      break
    }
    case 'interruptores': {
      const esperado = cfg.estadoCorrecto || {}
      resuelta = Object.entries(esperado).every(
        ([nombre, valor]) => Boolean(respuesta?.[nombre]) === Boolean(valor)
      )
      break
    }
    case 'sliders': {
      const controles = cfg.controles || []
      resuelta = controles.every((c) => {
        const val = Number(respuesta?.[c.id])
        return Number.isFinite(val) && Math.abs(val - c.objetivo) <= (c.tolerancia ?? 3)
      })
      break
    }
  }

  if (!resuelta) {
    return { ok: false, message: 'Configuración incorrecta. Pide los datos exactos del manual.' }
  }

  room.mission.averias = room.mission.averias.filter((a) => a.id !== averia.id)
  io.to(room.id).emit('server:shipState', buildShipStatePayload(room))
  io.to(room.id).emit('server:breakdownResolved', {
    zoneId: averia.zoneId,
    nombre: averia.nombre,
  })

  return { ok: true, message: `${averia.nombre} reparado correctamente.` }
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

    const drainExtra = mission.averias.reduce(
      (acc, a) => acc + (a.drenajeOxigenoExtra ?? 0.35),
      0
    )
    const drain = BASE_O2_DRAIN_PER_SEC + drainExtra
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