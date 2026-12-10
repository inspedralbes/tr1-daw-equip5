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

// Texto que acompaña al color (el color nunca va solo)
const textoIntegridad = computed(
  () => ({ normal: 'Estable', alerta: 'Dañada', critico: 'Crítica' })[nivelIntegridad.value],
)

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
  socket.on('server:gameOver', alTerminarPartida)
})

onUnmounted(() => {
  socket.off('server:shipState', alRecibirShipState)
  socket.off('game:started', alIniciarPartida)
  socket.off('server:gameOver', alTerminarPartida)
})
</script>

<template>
  <section class="hud" aria-label="Integridad y tiempo de la misión">
    <div class="metrica metrica-integridad" :class="nivelIntegridad">
      <div class="metrica-cabecera">
        <span class="etiqueta-consola metrica-etiqueta">
          <svg class="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          Integridad
        </span>
        <span class="estado-texto">{{ textoIntegridad }}</span>
      </div>
      <div class="metrica-cuerpo">
        <strong class="metrica-numero">{{ integridad }}<small>%</small></strong>
        <div
          class="barra"
          role="progressbar"
          aria-label="Integridad del casco"
          :aria-valuenow="integridad"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuetext="`${integridad} %, ${textoIntegridad}`"
        >
          <div class="barra-relleno" :style="{ width: `${integridad}%` }"></div>
        </div>
      </div>
    </div>

    <div class="separador" aria-hidden="true"></div>

    <div class="metrica metrica-tiempo" :class="nivelTiempo">
      <span class="etiqueta-consola metrica-etiqueta">
        <svg class="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
        Tiempo
      </span>
      <strong class="reloj" :aria-label="`Quedan ${tiempoFormateado}`">{{ tiempoFormateado }}</strong>
    </div>
  </section>
</template>

<style scoped>
.hud {
  display: flex;
  align-items: stretch;
  gap: var(--sp-4);
  flex-shrink: 0;
  padding: var(--sp-3) var(--sp-4);
  background: rgba(30, 41, 59, 0.9); /* Transparencia para el blur */
  border: var(--borde);
  border-radius: var(--radio-2);
  box-shadow: 0 4px 20px rgba(15, 23, 42, 0.5), inset 0 0 15px rgba(51, 65, 85, 0.5);
  backdrop-filter: blur(10px);
}

.metrica {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: var(--sp-1);
  --nivel: var(--c-cian);
  color: var(--nivel);
}

.metrica.alerta {
  --nivel: var(--c-ambar);
}

.metrica.critico {
  --nivel: var(--c-rojo);
}

.metrica-integridad {
  min-width: 240px;
}

.metrica-cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
}

.metrica-etiqueta {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  color: var(--c-texto-3);
}

.icono {
  width: 14px;
  height: 14px;
  color: var(--nivel);
  flex-shrink: 0;
}

.estado-texto {
  font-size: var(--texto-xs);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.metrica-cuerpo {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
}

.metrica-numero {
  min-width: 3.6ch;
  font-size: var(--texto-xl);
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.metrica-numero small {
  font-size: var(--texto-sm);
  margin-left: 2px;
}

.barra {
  flex: 1;
  height: 10px;
  background: var(--c-fondo-hundido);
  border: 1px solid var(--c-borde);
  border-radius: 2px;
  overflow: hidden;
}

.barra-relleno {
  height: 100%;
  background: currentcolor;
  transition: width 0.35s ease;
}

.separador {
  width: 1px;
  background: var(--c-borde);
}

.metrica-tiempo {
  min-width: 112px;
}

.reloj {
  font-size: var(--texto-xl);
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
}

/* --- ANIMACIONES DE ESTADO CRÍTICO (FUSIONADAS) --- */
@keyframes pulse-critical {
  0% { opacity: 1; text-shadow: 0 0 5px var(--c-rojo); }
  50% { opacity: 0.5; text-shadow: 0 0 20px var(--c-rojo); }
  100% { opacity: 1; text-shadow: 0 0 5px var(--c-rojo); }
}

@keyframes bg-pulse-critical {
  0% { background-color: var(--c-rojo); box-shadow: 0 0 5px var(--c-rojo); }
  50% { background-color: #b91c1c; box-shadow: 0 0 15px var(--c-rojo); }
  100% { background-color: var(--c-rojo); box-shadow: 0 0 5px var(--c-rojo); }
}

.critico .metrica-numero, 
.critico .reloj, 
.critico .icono {
  animation: pulse-critical 1s infinite ease-in-out;
}

.critico .barra-relleno {
  animation: bg-pulse-critical 1s infinite ease-in-out;
}

@media (max-width: 480px) {
  .hud {
    gap: var(--sp-3);
    padding: var(--sp-3);
  }

  .metrica-integridad {
    min-width: 0;
    flex: 1;
  }

  .metrica-tiempo {
    min-width: 0;
  }
}
</style>