<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'

import PlazaCanvas from '@/components/PlazaCanvas.vue'
import ZonaFeedback from '@/components/ZonaFeedback.vue'
import CrewPanel from '@/components/CrewPanel.vue'
import MissionHud from '@/components/MissionHud.vue'
import VideoPanel from '@/components/VideoPanel.vue'
import AlarmPanel from '@/components/AlarmPanel.vue'
import ManualNoteModal from '@/components/ManualNoteModal.vue'
import IntroVideo from '@/components/IntroVideo.vue'
import RepairPanel from '@/components/RepairPanel.vue'
import GameOverModal from '@/components/GameOverModal.vue' // Feature: Modulo Game Over
import BotonSonido from '@/components/BotonSonido.vue' // Dev: Botón de sonido

import { iniciarSonido, detenerSonido, reproducir } from '@/services/sonido'
import { iniciarMovimiento, detenerMovimiento } from '@/services/movimiento'
import { socket } from '@/services/socket'
import { useUserStore } from '@/stores/user'
import { iniciarWebRTC, detenerWebRTC } from '@/services/webrtc'
import { useGameStore } from '@/stores/game'
import { bus } from '@/game/bus'

const user = useUserStore()
const game = useGameStore()
const router = useRouter()
const zonaActual = ref('')

const shipStateGlobal = ref({})
const panelActual = ref(null)
const errorReparacion = ref('')
const enIntercom = ref(0)

const estadoPartida = ref(null) // 'won' o 'lost'
const tiempoPartida = ref(0)

const averiasGlobales = computed(() => shipStateGlobal.value.averias || [])
const averiaEnMiSala = computed(() => averiasGlobales.value.find((a) => a.zoneId === user.zoneId))

function pedirPanelConsola() {
  if (averiaEnMiSala.value && !panelActual.value) {
    socket.emit('client:requestPanel')
  }
}

function alRecibirPanel(datos) {
  panelActual.value = datos
  errorReparacion.value = ''
}

// #153: aviso «Sistema reparado» y contador de fallos (para sacudir el panel)
const avisoReparado = ref(false)
const fallosReparacion = ref(0)
let timerReparado = null

function alIntentarReparar(intento) {
  socket.emit('client:repairAttempt', { respuesta: intento }, (res) => {
    if (res?.ok) {
      panelActual.value = null
      errorReparacion.value = ''
      avisoReparado.value = true
      clearTimeout(timerReparado)
      timerReparado = setTimeout(() => (avisoReparado.value = false), 2500)
    } else if (res?.message) {
      errorReparacion.value = res.message
      fallosReparacion.value++
      reproducir('reparacionError') // Dev: Efecto de sonido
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

// «Repetir»: el servidor resetea la nave y avisa a toda la tripulación con
// 'game:reset-to-lobby' (ver alVolverAlHangar). El modal se cierra con ese aviso.
function reiniciarPartida() {
  socket.emit('game:restart-request')
}

function alVolverAlHangar() {
  estadoPartida.value = null
  shipStateGlobal.value = {}
  panelActual.value = null
  user.setZone(null)
  game.reset()
  router.push('/hangar')
}

// «Salir»: hay que dejar la nave también en el servidor; si no, seguiríamos
// contando como tripulantes y bloquearíamos la nave.
function abandonarNave() {
  socket.emit('lobby:leave-room')
  game.reset()
  router.push('/summary')
}
function alTerminarPartida(payload) {
  estadoPartida.value = payload.status
  tiempoPartida.value = payload.elapsedSeconds ?? 0

  if (payload.stats) {
    sessionStorage.setItem('missionStats', JSON.stringify(payload.stats))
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

socket.on('server:gameOver', alTerminarPartida)
  
  socket.on('game:reset-to-lobby', alVolverAlHangar)

  window.addEventListener('keydown', alPulsarTeclaNave)
})

onBeforeUnmount(() => {
  detenerMovimiento()
  detenerWebRTC()
  detenerSonido() // Dev: Apagar sonido
  clearTimeout(timerReparado)
  socket.off('server:shipState', alRecibirShipState)
  socket.off('server:panelData', alRecibirPanel)
  socket.off('zone:entered', alEntrarZona)
  socket.off('zone:left', alSalirZona)
  socket.off('intercom:state', alCambiarIntercom)
  socket.off('server:gameOver', alTerminarPartida)
  socket.off('game:reset-to-lobby', alVolverAlHangar)

  window.removeEventListener('keydown', alPulsarTeclaNave)
})
</script>

<template>
  <div class="nave">
    <IntroVideo v-if="game.introPendiente" @cerrar="game.cerrarIntro()" />

    <GameOverModal
  v-if="estadoPartida === 'won' || estadoPartida === 'lost'"
  :status="estadoPartida"
  :ship-state="shipStateGlobal"
  :elapsed-seconds="tiempoPartida"
  @repeat="reiniciarPartida"
  @leave="abandonarNave"
/>

    <header class="nave-estado" aria-label="Estado de la misión">
      <MissionHud />
      <AlarmPanel />
      <BotonSonido />
    </header>

    <main class="nave-mapa">
      <PlazaCanvas />
    </main>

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
          <p v-if="avisoReparado" class="aviso-reparado" role="status">
            ✔ Sistema reparado
          </p>
        </Transition>

        <Transition name="aparecer">
          <button v-if="averiaEnMiSala && !panelActual" type="button" class="btn btn-accion" @click="pedirPanelConsola">
            <kbd class="tecla-atajo">E</kbd>
            Reparar la consola de esta sala
          </button>
        </Transition>
      </div>
    </footer>

    <ManualNoteModal :ship-state="shipStateGlobal" />
    <RepairPanel v-if="panelActual" :panel="panelActual" :error-msg="errorReparacion" :fallos="fallosReparacion"
      @close="panelActual = null" @attempt="alIntentarReparar" />
  </div>
</template>

<style scoped>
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

/* #153: confirmación de reparación */
.aviso-reparado {
  padding: var(--sp-2) var(--sp-3);
  border: 1px solid var(--c-cian);
  border-radius: var(--radio-1);
  background: var(--c-cian-suave);
  color: var(--c-cian);
  font-weight: 700;
  animation: latido 0.6s ease-out 1;
}

@keyframes latido {
  from {
    transform: scale(0.9);
    opacity: 0;
  }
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
}
</style>