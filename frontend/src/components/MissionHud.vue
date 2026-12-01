<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { socket } from '@/services/socket'

const tiempoRestante = ref(300) // segundos
const oxigeno = ref(100) // porcentaje 0 - 100
const averiasActivas = ref(0)
const estadoMision = ref('playing') // 'playing' | 'won' | 'lost'

const tiempoFormateado = computed(() => {
  const total = Math.max(0, Math.floor(tiempoRestante.value))
  const min = String(Math.floor(total / 60)).padStart(2, '0')
  const seg = String(total % 60).padStart(2, '0')
  return `${min}:${seg}`
})

const nivelOxigeno = computed(() => {
  if (oxigeno.value <= 25) return 'critico'
  if (oxigeno.value <= 50) return 'alerta'
  return 'normal'
})

const nivelTiempo = computed(() => {
  if (tiempoRestante.value <= 30) return 'critico'
  if (tiempoRestante.value <= 60) return 'alerta'
  return 'normal'
})

function alRecibirTick(datos) {
  if (!datos) return
  if (typeof datos.timeRemaining === 'number') {
    tiempoRestante.value = datos.timeRemaining
  }
  if (typeof datos.oxygen === 'number') {
    oxigeno.value = Math.max(0, Math.min(100, datos.oxygen))
  }
  if (typeof datos.averiasActivas === 'number') {
    averiasActivas.value = datos.averiasActivas
  }
  if (datos.status) {
    estadoMision.value = datos.status
  }
}

function alIniciarPartida(datos) {
  const m = datos?.mission
  if (m) {
    alRecibirTick(m)
  } else {
    tiempoRestante.value = 300
    oxigeno.value = 100
    averiasActivas.value = 0
    estadoMision.value = 'playing'
  }
}

function alTerminarPartida(datos) {
  if (datos?.status) estadoMision.value = datos.status
  if (typeof datos?.timeRemaining === 'number') tiempoRestante.value = datos.timeRemaining
  if (typeof datos?.oxygen === 'number') oxigeno.value = datos.oxygen
}

onMounted(() => {
  socket.on('game:tick', alRecibirTick)
  socket.on('game:started', alIniciarPartida)
  socket.on('game:ended', alTerminarPartida)
})

onUnmounted(() => {
  socket.off('game:tick', alRecibirTick)
  socket.off('game:started', alIniciarPartida)
  socket.off('game:ended', alTerminarPartida)
})
</script>

<template>
  <section class="hud-mision" aria-label="Estado de la misión">
    <div class="metrica metrica-oxigeno">
      <div class="metrica-cabecera">
        <span class="metrica-etiqueta">
          <svg class="icono" :class="nivelOxigeno" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2" />
            <path d="M9.6 4.6A2 2 0 1 1 11 8H2" />
            <path d="M12.6 19.4A2 2 0 1 0 14 16H2" />
          </svg>
          Oxígeno
        </span>

        <div class="metrica-valores">
          <span v-if="averiasActivas > 0" class="badge-averia" title="Fugas activas">
            -{{ averiasActivas }} fuga{{ averiasActivas > 1 ? 's' : '' }}
          </span>
          <strong class="metrica-numero" :class="nivelOxigeno">
            {{ oxigeno }}%
          </strong>
        </div>
      </div>

      <div
        class="barra-fondo"
        role="progressbar"
        :aria-valuenow="oxigeno"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <div
          class="barra-relleno"
          :class="nivelOxigeno"
          :style="{ width: `${oxigeno}%` }"
        ></div>
      </div>
    </div>

    <div class="separador" aria-hidden="true"></div>

    <div class="metrica metrica-tiempo">
      <span class="metrica-etiqueta">
        <!-- Lucide: clock -->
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

.metrica {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.metrica-oxigeno {
  min-width: 190px;
}

.metrica-tiempo {
  min-width: 95px;
}

.metrica-cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.metrica-etiqueta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.78rem;
  font-weight: 600;
  color: #94a3b8;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.metrica-valores {
  display: flex;
  align-items: center;
  gap: 6px;
}

.badge-averia {
  font-size: 0.7rem;
  font-weight: 600;
  color: #fbbf24;
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(251, 191, 36, 0.35);
  border-radius: 999px;
  padding: 1px 6px;
}

.metrica-numero {
  font-size: 0.98rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.reloj-valor {
  font-size: 1.15rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}

.normal {
  color: #34d399;
}

.alerta {
  color: #fbbf24;
}

.critico {
  color: #f87171;
}

.barra-fondo {
  width: 100%;
  height: 8px;
  background: #0f172a;
  border: 1px solid #334155;
  border-radius: 999px;
  overflow: hidden;
}

.barra-relleno {
  height: 100%;
  border-radius: 999px;
  transition: width 0.35s ease, background-color 0.25s ease;
}

.barra-relleno.normal {
  background: #10b981;
}

.barra-relleno.alerta {
  background: #f59e0b;
}

.barra-relleno.critico {
  background: #ef4444;
}

.separador {
  width: 1px;
  align-self: stretch;
  background: #334155;
}

.icono {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
}
</style>