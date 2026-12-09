import { pool } from "./pool.js";

// Vuelca el snapshot de room.stats (ver state/stats.js) en las 4 tablas del
// esquema, dentro de una transacción. playerId/averiaId en memoria se
// traducen a los id SERIAL que genera la BD.
export async function guardarPartida(stats) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const { rows: [partida] } = await client.query(
      `INSERT INTO partidas (room_id, map_id, iniciada_at, finalizada_at, duracion_seg, resultado, motivo, integridad_final, num_jugadores)
       VALUES ($1, $2, to_timestamp($3 / 1000.0), to_timestamp($4 / 1000.0), $5, $6, $7, $8, $9)
       RETURNING id`,
      [
        stats.roomId,
        stats.mapId,
        stats.iniciadaAt,
        stats.finalizadaAt,
        stats.duracionSeg,
        stats.resultado,
        stats.motivo,
        stats.integridadFinal,
        stats.jugadores.size,
      ]
    );

    const jugadorDbIdPorPlayerId = new Map();
    for (const [playerId, j] of stats.jugadores) {
      const { rows: [jp] } = await client.query(
        `INSERT INTO jugadores_partida (partida_id, player_name, tiempo_conectado_seg, tiempo_operador_seg, lecturas_manual)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [partida.id, j.playerName, j.tiempoConectadoSeg, j.tiempoOperadorSeg, j.lecturasManual]
      );
      jugadorDbIdPorPlayerId.set(playerId, jp.id);
    }

    const averiaDbIdPorAveriaId = new Map();
    for (const [averiaId, a] of stats.averias) {
      const resueltaPorDbId = a.resueltaPorId ? jugadorDbIdPorPlayerId.get(a.resueltaPorId) ?? null : null;
      const { rows: [av] } = await client.query(
        `INSERT INTO averias (partida_id, template_id, zona_id, mecanica, creada_at, resuelta_at, tiempo_resolucion_seg, resuelta_por_id)
         VALUES ($1, $2, $3, $4, to_timestamp($5 / 1000.0), to_timestamp($6 / 1000.0), $7, $8)
         RETURNING id`,
        [
          partida.id,
          a.templateId,
          a.zoneId,
          a.mecanica,
          a.creadaAt,
          a.resueltaAt,
          a.tiempoResolucionSeg,
          resueltaPorDbId,
        ]
      );
      averiaDbIdPorAveriaId.set(averiaId, av.id);
    }

    for (const intento of stats.intentos) {
      await client.query(
        `INSERT INTO intentos_reparacion (averia_id, jugador_partida_id, exito, creada_at)
         VALUES ($1, $2, $3, to_timestamp($4 / 1000.0))`,
        [
          averiaDbIdPorAveriaId.get(intento.averiaId) ?? null,
          jugadorDbIdPorPlayerId.get(intento.playerId) ?? null,
          intento.exito,
          intento.ts,
        ]
      );
    }

    await client.query("COMMIT");
    return partida.id;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function obtenerResumenGeneral() {
  const { rows: [resumen] } = await pool.query(`
    SELECT
      count(*)::int AS total_partidas,
      round(100.0 * count(*) FILTER (WHERE resultado = 'won') / NULLIF(count(*), 0), 1) AS porcentaje_victorias,
      round(avg(duracion_seg))::int AS duracion_media_seg
    FROM partidas
  `);
  return resumen;
}

export async function obtenerAveriasMasFrecuentes(limit = 10) {
  const { rows } = await pool.query(
    `SELECT
       template_id,
       mecanica,
       count(*)::int AS veces,
       round(avg(tiempo_resolucion_seg))::int AS tiempo_medio_resolucion_seg
     FROM averias
     WHERE resuelta_at IS NOT NULL
     GROUP BY template_id, mecanica
     ORDER BY veces DESC
     LIMIT $1`,
    [limit]
  );
  return rows;
}

export async function obtenerRankingJugadores(limit = 10) {
  const { rows } = await pool.query(
    `SELECT
       player_name,
       count(DISTINCT partida_id)::int AS partidas_jugadas,
       sum(lecturas_manual)::int AS lecturas_manual_totales,
       sum(tiempo_operador_seg)::int AS tiempo_operador_total_seg
     FROM jugadores_partida
     GROUP BY player_name
     ORDER BY partidas_jugadas DESC
     LIMIT $1`,
    [limit]
  );
  return rows;
}
