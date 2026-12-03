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

import { iniciarMovimiento, detenerMovimiento } from '@/services/movimiento'
import { socket } from '@/services/socket'
import { useUserStore } from '@/stores/user'
import { iniciarWebRTC, detenerWebRTC } from '@/services/webrtc'
import { useGameStore } from '@/stores/game'
import { bus } from '@/game/bus'

const user = useUserStore()
const game = useGameStore()
const zonaActual = ref('')

const averiasGlobales = ref([])
const panelActual = ref(null)
const errorReparacion = ref('')
const enIntercom = ref(0)

const averiaEnMiSala = computed(() => {
  return averiasGlobales.value.find((a) => a.zoneId === user.zoneId)
})

const soyLector = computed(() => {
  if (!averiaEnMiSala.value) return false
  const miId = user.id || socket.id
  return averiaEnMiSala.value.readers?.includes(miId)
})

function pedirPanelConsola() {
  if (averiaEnMiSala.value && !panelActual.value && !soyLector.value) {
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
  if (Array.isArray(datos?.averias)) {
    averiasGlobales.value = datos.averias
  }
}

function alPulsarTeclaNave(e) {
  if ((e.key === 'e' || e.key === 'E') && e.target.tagName !== 'INPUT') {
    if (!soyLector.value) {
      pedirPanelConsola()
    }
  }
}

function alCambiarIntercom({ members = [] } = {}) {
  enIntercom.value = members.length
}

function alEntrarZona({ zoneId, name, members }) {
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
  
  socket.on('server:shipState', alRecibirShipState)
  socket.on('server:panelData', alRecibirPanel)
  socket.on('zone:entered', alEntrarZona)
  socket.on('zone:left', alSalirZona)
  socket.on('intercom:state', alCambiarIntercom)
  
  window.addEventListener('keydown', alPulsarTeclaNave)
  bus.on('interact:console', pedirPanelConsola)
})

onBeforeUnmount(() => {
  detenerMovimiento()
  detenerWebRTC()
  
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
    
    <div class="barra-superior-hud">
      <ZonaFeedback />
      <MissionHud />
    </div>

    <AlarmPanel />
    <ManualNoteModal />

    <RepairPanel 
      v-if="panelActual" 
      :panel="panelActual" 
      :error-msg="errorReparacion"
      @close="panelActual = null" 
      @attempt="alIntentarReparar" 
    />

    <Transition name="fade" mode="out-in">
      <button 
        v-if="averiaEnMiSala && !panelActual && !soyLector" 
        class="prompt-interaccion"
        @click="pedirPanelConsola"
      >
        <span class="tecla-e">E</span> Reparar Consola
      </button>

      <div 
        v-else-if="averiaEnMiSala && !panelActual && soyLector"
        class="prompt-interaccion prompt-bloqueado"
      >
        <span class="tecla-bloqueada">🔒</span> Reparación Bloqueada
      </div>
    </Transition>

    <main style="display: flex; gap: 20px; padding: 20px; font-family: sans-serif">
      <PlazaCanvas />
      <CrewPanel />
      <aside
        style="
          min-width: 260px;
          background: #1e293b;
          color: white;
          padding: 16px;
          border-radius: 10px;
        "
      >
        <p style="margin-bottom: 10px"><strong>Estás en:</strong> {{ zonaActual || 'Pasillo' }}</p>
        <p v-if="enIntercom > 0" style="margin-bottom: 10px">
          <strong>Intercom:</strong> {{ enIntercom }} conectado(s)
        </p>
        <VideoPanel />
      </aside>
    </main>
  </div>
</template>

<style scoped>
.vista-nave {
  width: 100vw;
  margin-left: calc(50% - 50vw);
}

.barra-superior-hud {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 20px 0;
}

.barra-superior-hud :deep(.hud-zona) {
  margin: 0;
  flex: 1;
}

.prompt-interaccion {
  position: fixed;
  bottom: 120px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 12px;
  background: rgba(15, 23, 42, 0.9);
  color: #f8fafc;
  border: 2px solid #34d399;
  border-radius: 999px;
  padding: 8px 24px 8px 8px;
  font-family: sans-serif;
  font-size: 1rem;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 10px 25px rgba(0,0,0,0.5);
  z-index: 500;
}

.prompt-interaccion:hover {
  background: #0f172a;
  transform: translateX(-50%) scale(1.05);
}

.tecla-e {
  background: #34d399;
  color: #022c22;
  border-radius: 50%;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 900;
}

.prompt-bloqueado {
  border-color: #ef4444;
  color: #fca5a5;
  cursor: not-allowed;
  padding: 8px 20px;
}

.prompt-bloqueado:hover {
  transform: translateX(-50%); /* Anulamos el scale(1.05) para que parezca desactivado */
  background: rgba(15, 23, 42, 0.9);
}

.tecla-bloqueada {
  font-size: 1.2rem;
}

.fade-enter-active, .fade-leave-active { transition: opacity 0.2s, transform 0.2s; }
.fade-enter-from, .fade-leave-to { opacity: 0; transform: translate(-50%, 20px); }
</style>