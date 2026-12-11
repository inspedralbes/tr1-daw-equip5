<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()

const loading = ref(true)
const dbError = ref(false)
const globalStats = ref({
  totalPartidas: 0,
  victoriaPorcentaje: 0,
  duracionMedia: 0
})
const topJugadores = ref([])

const missionStats = ref(null)

const tripulanteMVP = computed(() => {
  const stats = missionStats.value

  if (!Array.isArray(stats?.jugadores) || !Array.isArray(stats?.averias)) {
    return null
  }

  const puntuaciones = stats.jugadores.map((jugador) => {
    const reparaciones = stats.averias.filter(
      (averia) => averia.resueltaPorId === jugador.playerId
    ).length

    return {
      nombre: jugador.playerName,
      puntuacion: reparaciones
    }
  })

  const ganador = puntuaciones
    .filter((jugador) => jugador.puntuacion > 0)
    .sort((a, b) => b.puntuacion - a.puntuacion)[0]

  return ganador || null
})

async function fetchDatabaseStats() {
  try {
    const resGeneral = await fetch('/api/stats/resumen')
    const dataGeneral = await resGeneral.json()
    globalStats.value = {
      totalPartidas: dataGeneral.total_partidas || 0,
      victoriaPorcentaje: dataGeneral.porcentaje_victorias || 0,
      duracionMedia: dataGeneral.duracion_media_seg || 0
    }

    const resRanking = await fetch('/api/stats/ranking-jugadores')
    topJugadores.value = await resRanking.json()

  } catch (err) {
    console.error("Error cargando estadísticas:", err)
    dbError.value = true
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  try {
    const datos = sessionStorage.getItem('missionStats')
    missionStats.value = datos ? JSON.parse(datos) : null
  } catch (error) {
    console.error('Error cargando estadísticas de misión:', error)
    missionStats.value = null
  }

  fetchDatabaseStats()
})
</script>

<template>
  <div class="summary-container">
    <div class="summary-card">
      <header class="card-header">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
          <polyline points="14 2 14 8 20 8"/>
          <line x1="16" y1="13" x2="8" y2="13"/>
          <line x1="16" y1="17" x2="8" y2="17"/>
          <polyline points="10 9 9 9 8 9"/>
        </svg>
        <h1>Informe de Misión</h1>
      </header>

      <div class="dashboard-grid">
        
        <section class="panel mvp-panel">
          <h3>MVP de la Misión</h3>
          <div v-if="tripulanteMVP" class="mvp-content">
            <div class="mvp-avatar">
              {{ tripulanteMVP.nombre.charAt(0).toUpperCase() }}
              <div class="crown">👑</div>
            </div>
            <div class="mvp-info">
              <strong class="mvp-name">{{ tripulanteMVP.nombre }}</strong>
              <span class="mvp-score">{{ tripulanteMVP.puntuacion }} averías reparadas</span>
            </div>
          </div>
          <p v-else class="text-muted">No hubo reparaciones exitosas.</p>
        </section>

        <section class="panel global-panel">
          <h3>Estadísticas Globales del Servidor</h3>
          <div v-if="loading" class="loader">Cargando base de datos...</div>
          <div v-else-if="dbError" class="error-box">Error de conexión con la BD (PostgreSQL)</div>
          <div v-else class="global-stats-grid">
            <div class="stat-item">
              <span class="stat-label">Misiones Totales</span>
              <strong class="stat-value">{{ globalStats.totalPartidas }}</strong>
            </div>
            <div class="stat-item">
              <span class="stat-label">Ratio Supervivencia</span>
              <strong class="stat-value text-green">{{ globalStats.victoriaPorcentaje }}%</strong>
            </div>
            <div class="stat-item">
              <span class="stat-label">Duración Media</span>
              <strong class="stat-value">{{ Math.floor(globalStats.duracionMedia / 60) }}m {{ globalStats.duracionMedia % 60 }}s</strong>
            </div>
          </div>
        </section>

        <section class="panel ranking-panel full-width">
          <h3>Operadores más Veteranos</h3>
          <div v-if="loading" class="loader">Cargando ranking...</div>
          <table v-else-if="topJugadores.length > 0" class="ranking-table">
            <thead>
              <tr>
                <th>Tripulante</th>
                <th>Misiones Jugadas</th>
                <th>Averías diagnosticadas</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(jugador, idx) in topJugadores" :key="idx">
                <td class="player-cell">
                  <span class="rank-badge" :class="`rank-${idx + 1}`">#{{ idx + 1 }}</span>
                  {{ jugador.player_name }}
                </td>
                <td>{{ jugador.partidas_jugadas }}</td>
                <td>{{ jugador.lecturas_manual_totales }}</td>
              </tr>
            </tbody>
          </table>
          <p v-else class="text-muted">Aún no hay suficientes datos históricos.</p>
        </section>

      </div>

      <footer class="card-footer">
        <button class="btn-primary" @click="router.push('/')">Volver al Hangar Base</button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.summary-container { min-height: 100vh; background: #020617; display: flex; align-items: center; justify-content: center; padding: 20px; font-family: sans-serif; }
.summary-card { background: #0f172a; border: 2px solid #334155; border-radius: 12px; width: 100%; max-width: 800px; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5); overflow: hidden; }

.card-header { background: #1e293b; padding: 20px 30px; border-bottom: 2px solid #334155; display: flex; align-items: center; gap: 15px; }
.card-header svg { width: 28px; height: 28px; color: #38bdf8; }
.card-header h1 { margin: 0; color: #f8fafc; font-size: 1.5rem; letter-spacing: 1px; }

.dashboard-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; padding: 30px; }
.panel { background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 20px; }
.full-width { grid-column: 1 / -1; }
.panel h3 { margin: 0 0 15px 0; color: #94a3b8; font-size: 0.9rem; text-transform: uppercase; letter-spacing: 1px; border-bottom: 1px solid #334155; padding-bottom: 10px; }

.mvp-content { display: flex; align-items: center; gap: 15px; background: rgba(56, 189, 248, 0.1); border: 1px solid #38bdf8; padding: 15px; border-radius: 8px; }
.mvp-avatar { position: relative; width: 50px; height: 50px; background: #0ea5e9; border-radius: 50%; display: grid; place-items: center; font-size: 1.5rem; font-weight: bold; color: white; }
.crown { position: absolute; top: -12px; right: -5px; font-size: 1.2rem; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.5)); }
.mvp-info { display: flex; flex-direction: column; gap: 4px; }
.mvp-name { color: #f8fafc; font-size: 1.2rem; }
.mvp-score { color: #38bdf8; font-size: 0.9rem; font-weight: bold; }

.global-stats-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; }
.stat-item { display: flex; flex-direction: column; gap: 5px; }
.stat-label { font-size: 0.8rem; color: #64748b; font-weight: bold; text-transform: uppercase; }
.stat-value { font-size: 1.5rem; color: #e2e8f0; font-family: monospace; }
.text-green { color: #10b981; }

.ranking-table { width: 100%; border-collapse: collapse; text-align: left; }
.ranking-table th { color: #64748b; font-size: 0.8rem; text-transform: uppercase; padding-bottom: 10px; border-bottom: 1px solid #334155; }
.ranking-table td { padding: 12px 0; border-bottom: 1px solid rgba(51, 65, 85, 0.5); color: #cbd5e1; font-family: monospace; font-size: 1rem; }
.ranking-table tbody tr:last-child td { border-bottom: none; }
.player-cell { display: flex; align-items: center; gap: 10px; font-family: sans-serif; font-weight: bold; color: #f8fafc; }
.rank-badge { background: #334155; color: #94a3b8; padding: 2px 6px; border-radius: 4px; font-size: 0.8rem; }
.rank-1 { background: #ca8a04; color: white; }
.rank-2 { background: #94a3b8; color: white; }
.rank-3 { background: #9a3412; color: white; }

.text-muted { color: #64748b; font-style: italic; }
.error-box { background: rgba(239, 68, 68, 0.1); border: 1px solid #ef4444; color: #fca5a5; padding: 10px; border-radius: 4px; font-size: 0.9rem; }

.card-footer { padding: 20px 30px; background: #0f172a; border-top: 1px solid #334155; display: flex; justify-content: flex-end; }
.btn-primary { background: #38bdf8; color: #082f49; border: none; padding: 12px 24px; border-radius: 6px; font-weight: bold; font-size: 1rem; cursor: pointer; transition: background 0.2s; }
.btn-primary:hover { background: #0ea5e9; }

@media (max-width: 650px) { .dashboard-grid { grid-template-columns: 1fr; } }
</style>