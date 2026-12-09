// Recoge en memoria lo que pasa durante una partida (room.stats), lista para
// volcarse a BD en finalizeStats(). Las claves de los Map son los playerId/averiaId
// que ya usa el resto del estado (socket.id y `${templateId}-${timestamp}`).

export function initStats(room) {
  const jugadores = new Map()
  for (const [id, j] of room.players) {
    jugadores.set(id, {
      playerName: j.name,
      tiempoConectadoSeg: 0,
      tiempoOperadorSeg: 0,
      lecturasManual: 0,
      conectadoDesde: Date.now(),
      desconectadoAt: null,
      operadorDesde: null,
    })
  }

  room.stats = {
    roomId: room.id,
    mapId: room.mapId,
    iniciadaAt: Date.now(),
    finalizadaAt: null,
    duracionSeg: null,
    resultado: null,
    motivo: null,
    integridadFinal: null,
    jugadores,
    averias: new Map(),
    intentos: [],
  }
  return room.stats
}

export function registrarAveria(room, averia) {
  room.stats?.averias.set(averia.id, {
    templateId: averia.templateId,
    zoneId: averia.zoneId,
    mecanica: averia.mecanica,
    creadaAt: averia.createdAt,
    resueltaAt: null,
    tiempoResolucionSeg: null,
    resueltaPorId: null,
  })
}

export function registrarIntentoReparacion(room, averiaId, playerId, exito) {
  const stats = room.stats
  if (!stats) return

  stats.intentos.push({ averiaId, playerId, exito, ts: Date.now() })

  if (exito) {
    const a = stats.averias.get(averiaId)
    if (a) {
      a.resueltaAt = Date.now()
      a.tiempoResolucionSeg = Math.round((a.resueltaAt - a.creadaAt) / 1000)
      a.resueltaPorId = playerId
    }
  }
}

export function registrarLecturaManual(room, playerId) {
  const j = room.stats?.jugadores.get(playerId)
  if (j) j.lecturasManual += 1
}

// Cierra el turno de operador actual (si hay uno) y acumula su tiempo.
export function registrarFinOperador(room) {
  const stats = room.stats
  if (!stats) return
  const ahora = Date.now()
  for (const j of stats.jugadores.values()) {
    if (j.operadorDesde) {
      j.tiempoOperadorSeg += Math.round((ahora - j.operadorDesde) / 1000)
      j.operadorDesde = null
    }
  }
}

export function registrarCambioOperador(room, nuevoOperadorId) {
  registrarFinOperador(room)
  const nuevo = room.stats?.jugadores.get(nuevoOperadorId)
  if (nuevo) nuevo.operadorDesde = Date.now()
}

export function registrarSalidaJugador(room, playerId) {
  const j = room.stats?.jugadores.get(playerId)
  if (!j || j.desconectadoAt) return
  j.tiempoConectadoSeg += Math.round((Date.now() - j.conectadoDesde) / 1000)
  j.desconectadoAt = Date.now()
}

export function finalizeStats(room, resultado, motivo, integridadFinal) {
  const stats = room.stats
  if (!stats) return null

  registrarFinOperador(room)

  const ahora = Date.now()
  for (const j of stats.jugadores.values()) {
    if (!j.desconectadoAt) {
      j.tiempoConectadoSeg += Math.round((ahora - j.conectadoDesde) / 1000)
      j.desconectadoAt = ahora
    }
  }

  stats.finalizadaAt = ahora
  stats.duracionSeg = Math.round((ahora - stats.iniciadaAt) / 1000)
  stats.resultado = resultado
  stats.motivo = motivo
  stats.integridadFinal = integridadFinal

  return stats
}
