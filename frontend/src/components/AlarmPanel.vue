<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { socket } from '@/services/socket'
import { useUserStore } from '@/stores/user'

const user = useUserStore()
const averias = ref([])
const ultimaAlarma = ref(null)
let timerBanner = null

// ---------- #107: sonido de alarma ----------
const CLAVE_SONIDO = 'alerta-roja:sonido-alarma'
const sonidoActivo = ref(leerPreferencia())
let audio = null

function leerPreferencia() {
  try {
    return localStorage.getItem(CLAVE_SONIDO) !== 'no'
  } catch {
    return true
  }
}

function alternarSonido() {
  sonidoActivo.value = !sonidoActivo.value
  try {
    localStorage.setItem(CLAVE_SONIDO, sonidoActivo.value ? 'si' : 'no')
  } catch {
    // sin almacenamiento: se recordará solo hasta recargar
  }
}

// "Bip-bip" hecho con el navegador: no hace falta ningún fichero de audio
function sonarAlarma() {
  if (!sonidoActivo.value) return
  audio ??= new AudioContext()
  const ahora = audio.currentTime
  ;[880, 660, 880, 660].forEach((frecuencia, i) => {
    const osc = audio.createOscillator()
    const volumen = audio.createGain()
    osc.type = 'square'
    osc.frequency.value = frecuencia
    volumen.gain.value = 0.06 // bajito, que no moleste
    osc.connect(volumen).connect(audio.destination)
    osc.start(ahora + i * 0.18)
    osc.stop(ahora + i * 0.18 + 0.15)
  })
}

function alRecibirShipState(datos) {
  if (!datos) return
  if (Array.isArray(datos.averias)) {
    averias.value = datos.averias
  }
}

function alNuevaAveria(datos) {
  const averia = datos?.averia
  if (!averia) return

  if (!averias.value.some((a) => a.id === averia.id)) {
    averias.value = [...averias.value, averia]
  }

  ultimaAlarma.value = averia
  clearTimeout(timerBanner)
  timerBanner = setTimeout(() => {
    ultimaAlarma.value = null
  }, 4000)

  sonarAlarma()
}

function alIniciarPartida(datos) {
  averias.value = Array.isArray(datos?.shipState?.averias)
    ? datos.shipState.averias
    : []
  ultimaAlarma.value = null
}

onMounted(() => {
  socket.on('server:shipState', alRecibirShipState)
  socket.on('server:breakdown', alNuevaAveria)
  socket.on('game:started', alIniciarPartida)
})

onUnmounted(() => {
  clearTimeout(timerBanner)
  socket.off('server:shipState', alRecibirShipState)
  socket.off('server:breakdown', alNuevaAveria)
  socket.off('game:started', alIniciarPartida)
  audio?.close()
})
</script>

<template>
  <section
    class="alarmas"
    :class="{ 'hay-averias': averias.length > 0 }"
    aria-labelledby="alarmas-titulo"
  >
    <!-- Anuncio para lectores de pantalla cuando salta una avería nueva -->
    <p class="solo-lector" role="alert" aria-live="assertive">
      <template v-if="ultimaAlarma">
        Avería detectada en {{ ultimaAlarma.nombre }}: {{ ultimaAlarma.tipo }}
      </template>
    </p>

    <div class="alarmas-cabecera">
      <h2 id="alarmas-titulo" class="etiqueta-consola alarmas-titulo">
        <svg class="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
          <line x1="12" x2="12" y1="9" y2="13" />
          <line x1="12" x2="12.01" y1="17" y2="17" />
        </svg>
        Averías activas
        <span class="contador" :class="averias.length ? 'insignia insignia-rojo' : 'insignia insignia-neutra'">
          {{ averias.length }}
        </span>
      </h2>
      <div class="cabecera-derecha">
        <span v-if="averias.length > 0" class="subtexto">Fuga de O₂ en curso</span>
        <button type="button" class="btn btn-sonido" :aria-pressed="sonidoActivo" @click="alternarSonido">
          {{ sonidoActivo ? '🔔 Sonido activado' : '🔕 Sonido silenciado' }}
        </button>
      </div>
    </div>

    <p v-if="averias.length === 0" class="sin-averias">Sin averías: todos los sistemas responden.</p>

    <ul v-else class="lista-averias">
      <li
        v-for="av in averias"
        :key="av.id"
        class="averia"
        :class="{
          'en-esta-sala': user.zoneId === av.zoneId,
          nueva: ultimaAlarma?.id === av.id,
        }"
      >
        <span class="averia-sala">
          <svg class="icono-pin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
          {{ av.nombre }}
        </span>
        <span class="averia-tipo">{{ av.tipo }}</span>
        <span v-if="ultimaAlarma?.id === av.id" class="insignia insignia-rojo">Nueva</span>
        <span v-if="user.zoneId === av.zoneId" class="insignia insignia-ambar">Estás aquí</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.alarmas {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: var(--sp-2);
  padding: var(--sp-3) var(--sp-4);
  background: var(--c-superficie);
  border: var(--borde);
  border-radius: var(--radio-2);
  overflow: hidden;
}

/* Con avería: marco rojo y franja industrial fina arriba (único sitio con franjas) */
.alarmas.hay-averias {
  border-color: var(--c-rojo);
  padding-top: calc(var(--sp-3) + 4px);
}

.alarmas.hay-averias::before {
  content: '';
  position: absolute;
  inset: 0 0 auto;
  height: 4px;
  background-image: repeating-linear-gradient(
    -45deg,
    var(--c-ambar) 0 6px,
    var(--c-fondo-hundido) 6px 12px
  );
}

.alarmas-cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
}

.alarmas-titulo {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
}

.hay-averias .alarmas-titulo {
  color: var(--c-rojo);
}

.icono {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}

.contador {
  font-variant-numeric: tabular-nums;
}

.subtexto {
  font-size: var(--texto-xs);
  font-weight: 700;
  color: var(--c-ambar);
  white-space: nowrap;
}

.sin-averias {
  font-size: var(--texto-sm);
  color: var(--c-texto-2);
}

.lista-averias {
  display: flex;
  gap: var(--sp-2);
  overflow-x: auto;
  padding-bottom: 2px;
}

.averia {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  flex-shrink: 0;
  padding: var(--sp-1) var(--sp-3);
  background: var(--c-fondo-hundido);
  border: 1px solid var(--c-rojo);
  border-left-width: 4px;
  border-radius: var(--radio-1);
  font-size: var(--texto-sm);
}

.averia.en-esta-sala {
  border-color: var(--c-ambar);
  background: var(--c-ambar-suave);
}

/* La avería recién llegada se ilumina una sola vez (no parpadea en bucle) */
.averia.nueva {
  animation: llegada 0.9s ease-out 1;
}

@keyframes llegada {
  from {
    background: var(--c-rojo-suave);
    box-shadow: 0 0 0 3px var(--c-rojo-suave);
  }
}

.averia-sala {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1);
  font-weight: 700;
  color: var(--c-texto);
}

.icono-pin {
  width: 13px;
  height: 13px;
  color: var(--c-rojo);
}

.averia-tipo {
  color: var(--c-texto-2);
}
.cabecera-derecha {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
}

.btn-sonido {
  min-height: 28px;
  padding: 2px var(--sp-2);
  font-size: var(--texto-xs);
}
</style>
