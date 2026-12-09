<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { socket } from '@/services/socket'

const tiempoRestante = ref(300)
const integridad = ref(100)
const averias = ref([])
const estadoMision = ref('playing')

const tiempoFormateado = computed(() => {
  const total = Math.max(0, Math.floor(tiempoRestante.value))
  const min = String(Math.floor(total / 60)).padStart(2, '0')
  const seg = String(total % 60).padStart(2, '0')
  return `${min}:${seg}`
})

const nivelIntegridad = computed(() => {
  if (integridad.value <= 25) return 'critico'
  if (integridad.value <= 50) return 'alerta'
  return 'normal'
})

const nivelTiempo = computed(() => {
  if (tiempoRestante.value <= 30) return 'critico'
  if (tiempoRestante.value <= 60) return 'alerta'
  return 'normal'
})

function alRecibirShipState(datos) {
  if (!datos) return
  if (typeof datos.timeRemaining === 'number') {
    tiempoRestante.value = datos.timeRemaining
  }
  if (typeof datos.integrity === 'number') {
    integridad.value = Math.max(0, Math.min(100, datos.integrity))
  }
  if (Array.isArray(datos.averias)) {
    averias.value = datos.averias
  }
  if (datos.status) {
    estadoMision.value = datos.status
  }
}

function alIniciarPartida(datos) {
  if (datos?.shipState) {
    alRecibirShipState(datos.shipState)
  } else {
    tiempoRestante.value = 300
    integridad.value = 100
    averias.value = []
    estadoMision.value = 'playing'
  }
}

function alTerminarPartida(datos) {
  if (datos?.status) estadoMision.value = datos.status
  if (typeof datos?.timeRemaining === 'number') tiempoRestante.value = datos.timeRemaining
  if (typeof datos?.integrity === 'number') integridad.value = datos.integrity
}

onMounted(() => {
  socket.on('server:shipState', alRecibirShipState)
  socket.on('game:started', alIniciarPartida)
  socket.on('game:ended', alTerminarPartida)
})

onUnmounted(() => {
  socket.off('server:shipState', alRecibirShipState)
  socket.off('game:started', alIniciarPartida)
  socket.off('game:ended', alTerminarPartida)
})
</script>

<template>
  <section class="hud-mision" aria-label="Estado de la misión">
    <div class="metrica metrica-integridad">
      <div class="metrica-cabecera">
        <span class="metrica-etiqueta">
          <!-- Icono de Escudo para Integridad -->
          <svg class="icono" :class="nivelIntegridad" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          Integridad
        </span>

        <div class="metrica-valores">
          <span v-if="averias.length > 0" class="badge-averia" title="Averías activas">
            {{ averias.length }} avería{{ averias.length > 1 ? 's' : '' }}
          </span>
          <strong class="metrica-numero" :class="nivelIntegridad">
            {{ integridad }}%
          </strong>
        </div>
      </div>

      <div class="barra-fondo" role="progressbar" :aria-valuenow="integridad" aria-valuemin="0" aria-valuemax="100">
        <div class="barra-relleno" :class="nivelIntegridad" :style="{ width: `${integridad}%` }"></div>
      </div>
    </div>

    <div class="separador" aria-hidden="true"></div>

    <div class="metrica metrica-tiempo">
      <span class="metrica-etiqueta">
        <svg class="icono" :class="nivelTiempo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
        Tiempo
      </span>

      <strong class="reloj-valor" :class="nivelTiempo">
        {{ tiempoFormateado }}
      </strong>
    </div>
  </section>
</template>

<style scoped>
.hud-mision {
  display: flex;
  align-items: center;
  gap: 18px;
  background: #1e293b;
  color: #f8fafc;
  border: 2px solid #334155;
  border-radius: 10px;
  padding: 10px 18px;
  font-family: sans-serif;
}
.metrica { display: flex; flex-direction: column; gap: 6px; }
.metrica-integridad { min-width: 195px; }
.metrica-tiempo { min-width: 95px; }
.metrica-cabecera { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.metrica-etiqueta { display: inline-flex; align-items: center; gap: 6px; font-size: 0.78rem; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.04em; }
.metrica-valores { display: flex; align-items: center; gap: 6px; }

.badge-averia {
  font-size: 0.7rem; font-weight: 600; color: #fbbf24; background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(251, 191, 36, 0.35); border-radius: 999px; padding: 1px 6px;
}
.metrica-numero { font-size: 0.98rem; font-weight: 700; font-variant-numeric: tabular-nums; }
.reloj-valor { font-size: 1.15rem; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.1; }

.normal { color: #34d399; }
.alerta { color: #fbbf24; }
.critico { color: #f87171; }

.barra-fondo { width: 100%; height: 8px; background: #0f172a; border: 1px solid #334155; border-radius: 999px; overflow: hidden; }
.barra-relleno { height: 100%; border-radius: 999px; transition: width 0.35s ease, background-color 0.25s ease; }
.barra-relleno.normal { background: #10b981; }
.barra-relleno.alerta { background: #f59e0b; }
.barra-relleno.critico { background: #ef4444; }

.separador { width: 1px; align-self: stretch; background: #334155; }
.icono { width: 15px; height: 15px; flex-shrink: 0; }

@keyframes pulse-critical {
  0% { opacity: 1; text-shadow: 0 0 5px #ef4444; }
  50% { opacity: 0.5; text-shadow: 0 0 20px #ef4444; }
  100% { opacity: 1; text-shadow: 0 0 5px #ef4444; }
}

@keyframes bg-pulse-critical {
  0% { background-color: #ef4444; box-shadow: 0 0 5px #ef4444; }
  50% { background-color: #b91c1c; box-shadow: 0 0 15px #ef4444; }
  100% { background-color: #ef4444; box-shadow: 0 0 5px #ef4444; }
}

.critico.metrica-numero, .critico.reloj-valor, .icono.critico {
  animation: pulse-critical 1s infinite ease-in-out;
}

.barra-relleno.critico {
  animation: bg-pulse-critical 1s infinite ease-in-out;
}

.hud-mision {
  box-shadow: 0 4px 20px rgba(15, 23, 42, 0.5), inset 0 0 15px rgba(51, 65, 85, 0.5);
  backdrop-filter: blur(10px);
  background: rgba(30, 41, 59, 0.9);
}

</style>