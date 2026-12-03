<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import PlazaCanvas from '@/components/PlazaCanvas.vue'
import ZonaFeedback from '@/components/ZonaFeedback.vue'
import CrewPanel from '@/components/CrewPanel.vue'
import MissionHud from '@/components/MissionHud.vue'
import VideoPanel from '@/components/VideoPanel.vue'
import AlarmPanel from '@/components/AlarmPanel.vue'
import ManualNoteModal from '@/components/ManualNoteModal.vue'
import IntroVideo from '@/components/IntroVideo.vue'
import RepairPanel from '@/components/RepairPanel.vue'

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

function alCambiarIntercom({ members = [] } = {}) { enIntercom.value = members.length }
function alEntrarZona({ zoneId, name }) { user.setZone(zoneId); zonaActual.value = name ?? zoneId }
function alSalirZona({ zoneId }) {
  if (user.zoneId === zoneId) { user.setZone(null); zonaActual.value = ''; panelActual.value = null }
}

onMounted(() => {
  iniciarMovimiento()
  iniciarWebRTC()
  socket.on('server:shipState', alRecibirShipState)
  socket.on('server:panelData', alRecibirPanel)
  socket.on('zone:entered', alEntrarZona)
  socket.on('zone:left', alSalirZona)
  socket.on('intercom:state', alCambiarIntercom)
  
  // Manejo de Victoria (Sobrevivir) y Derrota (Nave Destruida)
  socket.on('game:ended', (payload) => {
    estadoPartida.value = payload.status
  })
  
  window.addEventListener('keydown', alPulsarTeclaNave)
  bus.on('interact:console', pedirPanelConsola)
})

onBeforeUnmount(() => {
  detenerMovimiento(); detenerWebRTC()
  socket.off('server:shipState', alRecibirShipState)
  socket.off('server:panelData', alRecibirPanel)
  socket.off('zone:entered', alEntrarZona)
  socket.off('zone:left', alSalirZona)
  socket.off('intercom:state', alCambiarIntercom)
  window.removeEventListener('keydown', alPulsarTeclaNave)
  bus.off('interact:console', pedirPanelConsola)
})
</script>

<template>
  <div class="vista-nave">
    <IntroVideo v-if="game.introPendiente" @cerrar="game.cerrarIntro()" />

    <!-- PANTALLA FIN DE PARTIDA -->
    <div v-if="estadoPartida === 'won'" class="pantalla-fin victoria">
      <h1>¡SUPERVIVENCIA COMPLETADA!</h1>
      <p>5 minutos de infierno, pero la nave sigue entera.</p>
    </div>
    <div v-else-if="estadoPartida === 'lost'" class="pantalla-fin derrota">
      <h1>INTEGRIDAD CRÍTICA 0%</h1>
      <p>La nave ha sido destruida.</p>
    </div>
    
    <div class="barra-superior-hud">
      <ZonaFeedback />
      <MissionHud />
    </div>

    <AlarmPanel />
    <ManualNoteModal :ship-state="shipStateGlobal" />

    <RepairPanel 
      v-if="panelActual" :panel="panelActual" :error-msg="errorReparacion"
      @close="panelActual = null" @attempt="alIntentarReparar" 
    />

    <Transition name="fade" mode="out-in">
      <button v-if="averiaEnMiSala && !panelActual" class="prompt-interaccion" @click="pedirPanelConsola">
        <span class="tecla-e">E</span> Reparar Consola
      </button>
    </Transition>

    <main style="display: flex; gap: 20px; padding: 20px; font-family: sans-serif">
      <PlazaCanvas />
      <CrewPanel />
      <aside style="min-width: 260px; background: #1e293b; color: white; padding: 16px; border-radius: 10px;">
        <p style="margin-bottom: 10px"><strong>Estás en:</strong> {{ zonaActual || 'Pasillo' }}</p>
        <p v-if="enIntercom > 0" style="margin-bottom: 10px"><strong>Intercom:</strong> {{ enIntercom }} conectado(s)</p>
        <VideoPanel />
      </aside>
    </main>
  </div>
</template>

<style scoped>
.vista-nave { width: 100vw; margin-left: calc(50% - 50vw); }
.barra-superior-hud { display: flex; flex-wrap: wrap; align-items: stretch; justify-content: space-between; gap: 16px; padding: 16px 20px 0; }
.barra-superior-hud :deep(.hud-zona) { margin: 0; flex: 1; }

.prompt-interaccion {
  position: fixed; bottom: 120px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 12px;
  background: rgba(15, 23, 42, 0.9); color: #f8fafc; border: 2px solid #34d399; border-radius: 999px;
  padding: 8px 24px 8px 8px; font-family: sans-serif; font-size: 1rem; font-weight: 700; cursor: pointer;
  box-shadow: 0 10px 25px rgba(0,0,0,0.5); z-index: 500;
}
.prompt-interaccion:hover { background: #0f172a; transform: translateX(-50%) scale(1.05); }
.tecla-e { background: #34d399; color: #022c22; border-radius: 50%; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; font-weight: 900; }

.pantalla-fin {
  position: fixed; inset: 0; z-index: 9999; display: flex; flex-direction: column; align-items: center; justify-content: center; color: white;
}
.victoria { background: rgba(16, 185, 129, 0.95); }
.derrota { background: rgba(220, 38, 38, 0.95); }
.pantalla-fin h1 { font-size: 4rem; text-shadow: 0 4px 20px rgba(0,0,0,0.5); margin: 0; text-align: center; }
.pantalla-fin p { font-size: 1.5rem; font-weight: 600; text-align: center; }

.fade-enter-active, .fade-leave-active { transition: opacity 0.2s, transform 0.2s; }
.fade-enter-from, .fade-leave-to { opacity: 0; transform: translate(-50%, 20px); }
</style>