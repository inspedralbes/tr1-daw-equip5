<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import PlazaCanvas from '@/components/PlazaCanvas.vue'
import ZonaFeedback from '@/components/ZonaFeedback.vue'
import CrewPanel from '@/components/CrewPanel.vue'
import MissionHud from '@/components/MissionHud.vue'
import VideoPanel from '@/components/VideoPanel.vue'
import AlarmPanel from '@/components/AlarmPanel.vue'
import ManualNoteModal from '@/components/ManualNoteModal.vue'
import IntroVideo from '@/components/IntroVideo.vue'
import RepairPanel from '@/components/RepairPanel.vue'
import BotonSonido from '@/components/BotonSonido.vue'
import { iniciarSonido, detenerSonido, reproducir } from '@/services/sonido'

import { iniciarMovimiento, detenerMovimiento } from '@/services/movimiento'
import { socket } from '@/services/socket'
import { useUserStore } from '@/stores/user'
import { iniciarWebRTC, detenerWebRTC } from '@/services/webrtc'
import { useGameStore } from '@/stores/game'
import { bus } from '@/game/bus'

const user = useUserStore()
const game = useGameStore()
const zonaActual = ref('')

const shipStateGlobal = ref({})
const panelActual = ref(null)
const errorReparacion = ref('')
const enIntercom = ref(0)

const estadoPartida = ref(null) // 'won' o 'lost'
const datosFin = ref(null) // payload de game:ended (integridad y tiempo finales)

const averiasGlobales = computed(() => shipStateGlobal.value.averias || [])
const averiaEnMiSala = computed(() => averiasGlobales.value.find((a) => a.zoneId === user.zoneId))

function pedirPanelConsola() {
  // ELIMINADO EL BLOQUEO: Cualquiera que pulse E abre la consola, sea Operador o no
  if (averiaEnMiSala.value && !panelActual.value) {
    socket.emit('client:requestPanel')
  }
}

function alRecibirPanel(datos) {
  panelActual.value = datos
  errorReparacion.value = ''
}

function alIntentarReparar(intento) {
  socket.emit('client:repairAttempt', { respuesta: intento }, (res) => {
    if (res?.ok) {
      panelActual.value = null
      errorReparacion.value = ''
    } else if (res?.message) {
      errorReparacion.value = res.message
      reproducir('reparacionError')
    }
  })
}

function alRecibirShipState(datos) {
  shipStateGlobal.value = datos || {}
}

function alPulsarTeclaNave(e) {
  if ((e.key === 'e' || e.key === 'E') && e.target.tagName !== 'INPUT') {
    pedirPanelConsola()
  }
}

// Victoria (sobrevivir) o derrota (nave destruida)
function alTerminarPartida(payload) {
  estadoPartida.value = payload?.status ?? null
  datosFin.value = payload ?? null
}

function alCambiarIntercom({ members = [] } = {}) {
  enIntercom.value = members.length
}
function alEntrarZona({ zoneId, name }) {
  user.setZone(zoneId)
  zonaActual.value = name ?? zoneId
}
function alSalirZona({ zoneId }) {
  if (user.zoneId === zoneId) {
    user.setZone(null)
    zonaActual.value = ''
    panelActual.value = null
  }
}

onMounted(() => {
  iniciarMovimiento()
  iniciarWebRTC()
  iniciarSonido()  
  socket.on('server:shipState', alRecibirShipState)
  socket.on('server:panelData', alRecibirPanel)
  socket.on('zone:entered', alEntrarZona)
  socket.on('zone:left', alSalirZona)
  socket.on('intercom:state', alCambiarIntercom)
  socket.on('game:ended', alTerminarPartida)

  window.addEventListener('keydown', alPulsarTeclaNave)
  bus.on('interact:console', pedirPanelConsola)
})

onBeforeUnmount(() => {
  detenerMovimiento()
  detenerWebRTC()
  detenerSonido()
  socket.off('server:shipState', alRecibirShipState)
  socket.off('server:panelData', alRecibirPanel)
  socket.off('zone:entered', alEntrarZona)
  socket.off('zone:left', alSalirZona)
  socket.off('intercom:state', alCambiarIntercom)
  socket.off('game:ended', alTerminarPartida)
  window.removeEventListener('keydown', alPulsarTeclaNave)
  bus.off('interact:console', pedirPanelConsola)
})
</script>

<template>
  <div class="nave">
    <IntroVideo v-if="game.introPendiente" @cerrar="game.cerrarIntro()" />

    <!-- ===== Estado de misión: integridad · tiempo · averías ===== -->
    <header class="nave-estado" aria-label="Estado de la misión">
      <MissionHud />
      <AlarmPanel />
      <BotonSonido />
    </header>

    <!-- ===== Mapa de la nave ===== -->
    <main class="nave-mapa">
      <PlazaCanvas />
    </main>

    <!-- ===== Lateral: tripulación y comunicaciones ===== -->
    <aside class="nave-lateral" aria-label="Tripulación y comunicaciones">
      <CrewPanel />

      <section class="panel comunicaciones" aria-labelledby="titulo-comunicaciones">
        <div class="panel-cabecera">
          <h2 id="titulo-comunicaciones" class="panel-titulo">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9" />
              <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5" />
              <circle cx="12" cy="12" r="2" />
              <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5" />
              <path d="M19.1 4.9C23 8.8 23 15.1 19.1 19" />
            </svg>
            Comunicaciones
          </h2>
          <span v-if="enIntercom > 0" class="insignia insignia-cian" role="status">
            Intercom: {{ enIntercom }} conectado{{ enIntercom > 1 ? 's' : '' }}
          </span>
        </div>
        <VideoPanel />
      </section>
    </aside>

    <!-- ===== Sala actual · Interacción disponible ===== -->
    <footer class="nave-barra" aria-label="Sala actual e interacciones">
      <ZonaFeedback />
      <div id="interacciones-nave" class="interacciones">
        <Transition name="aparecer">
          <button
            v-if="averiaEnMiSala && !panelActual"
            type="button"
            class="btn btn-accion"
            @click="pedirPanelConsola"
          >
            <kbd class="tecla-atajo">E</kbd>
            Reparar la consola de esta sala
          </button>
        </Transition>
      </div>
    </footer>

    <!-- Modales y avisos (se pintan por encima; los avisos van a la barra inferior) -->
    <ManualNoteModal :ship-state="shipStateGlobal" />
    <RepairPanel
      v-if="panelActual"
      :panel="panelActual"
      :error-msg="errorReparacion"
      @close="panelActual = null"
      @attempt="alIntentarReparar"
    />

    <!-- ===== Fin de partida ===== -->
    <div
      v-if="estadoPartida === 'won' || estadoPartida === 'lost'"
      class="fin"
      :class="estadoPartida === 'won' ? 'fin-victoria' : 'fin-derrota'"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="fin-titulo"
      aria-describedby="fin-texto"
    >
      <section class="fin-panel">
        <p class="etiqueta-consola">Informe de misión</p>
        <template v-if="estadoPartida === 'won'">
          <h1 id="fin-titulo">¡Supervivencia completada!</h1>
          <p id="fin-texto">5 minutos de infierno, pero la nave sigue entera.</p>
        </template>
        <template v-else>
          <h1 id="fin-titulo">Integridad crítica: 0 %</h1>
          <p id="fin-texto">La nave ha sido destruida.</p>
        </template>
        <dl v-if="typeof datosFin?.integrity === 'number'" class="fin-datos">
          <div>
            <dt class="etiqueta-consola">Integridad final</dt>
            <dd>{{ datosFin.integrity }} %</dd>
          </div>
        </dl>
      </section>
    </div>
  </div>
</template>

<style scoped>
/* Escritorio: el mapa ocupa todo el alto libre y el lateral tiene ancho fijo */
.nave {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(280px, 24vw, 340px);
  grid-template-rows: auto minmax(0, 1fr) auto;
  grid-template-areas:
    'estado  estado'
    'mapa    lateral'
    'barra   barra';
  gap: var(--sp-3);
  height: 100vh;
  height: 100dvh;
  padding: var(--sp-3);
}

.nave-estado {
  grid-area: estado;
  display: flex;
  align-items: stretch;
  gap: var(--sp-3);
  min-width: 0;
}

.nave-mapa {
  grid-area: mapa;
  min-width: 0;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  /* el mapa se calcula con el tamaño de este hueco (cqw / cqh en PlazaCanvas) */
  container-type: size;
}

.nave-lateral {
  grid-area: lateral;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  overflow-y: auto;
  overscroll-behavior: contain;
}

.comunicaciones {
  flex-shrink: 0;
}

.nave-barra {
  grid-area: barra;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--sp-3);
  min-height: 56px;
  padding: var(--sp-2) var(--sp-4);
  background: var(--c-superficie);
  border: var(--borde);
  border-radius: var(--radio-2);
}

.interacciones {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: var(--sp-2);
  min-width: 0;
}

.btn-accion {
  border-color: var(--c-cian);
  background: var(--c-cian-suave);
}

.aparecer-enter-active,
.aparecer-leave-active {
  transition:
    opacity var(--t-media),
    transform var(--t-media);
}

.aparecer-enter-from,
.aparecer-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

/* ---------- Fin de partida ---------- */
.fin {
  position: fixed;
  inset: 0;
  z-index: var(--capa-fin);
  display: grid;
  place-items: center;
  padding: var(--sp-4);
  background: var(--c-velo);
}

.fin-panel {
  width: min(560px, 100%);
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  padding: var(--sp-6);
  background: var(--c-superficie);
  border: var(--borde);
  border-top: 4px solid var(--color-fin);
  border-radius: var(--radio-2);
  box-shadow: var(--sombra);
  text-align: center;
}

.fin-victoria {
  --color-fin: var(--c-cian);
}

.fin-derrota {
  --color-fin: var(--c-rojo);
}

.fin-panel h1 {
  font-size: var(--texto-xxl);
  color: var(--color-fin);
}

.fin-panel p {
  font-size: var(--texto-lg);
  color: var(--c-texto-2);
}

.fin-datos {
  display: flex;
  justify-content: center;
  gap: var(--sp-5);
  margin-top: var(--sp-2);
  padding-top: var(--sp-4);
  border-top: var(--borde);
}

.fin-datos dd {
  margin: 0;
  font-size: var(--texto-xl);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

/* Portátil estrecho: el lateral algo más fino */
@media (max-width: 1180px) {
  .nave {
    grid-template-columns: minmax(0, 1fr) 280px;
  }
}

/* Tableta y móvil: todo apilado debajo del mapa, con scroll vertical */
@media (max-width: 960px) {
  .nave {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: none;
    grid-template-areas:
      'estado'
      'mapa'
      'barra'
      'lateral';
    height: auto;
    min-height: 100dvh;
  }

  .nave-estado {
    flex-direction: column;
  }

  .nave-mapa {
    container-type: inline-size;
  }

  .nave-lateral {
    overflow: visible;
  }
}

@media (max-width: 480px) {
  .nave {
    padding: var(--sp-2);
    gap: var(--sp-2);
  }

  .fin-panel {
    padding: var(--sp-5) var(--sp-4);
  }

  .fin-panel h1 {
    font-size: var(--texto-xl);
  }
}
</style>
