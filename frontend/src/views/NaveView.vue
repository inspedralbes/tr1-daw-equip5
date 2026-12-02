<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import PlazaCanvas from '@/components/PlazaCanvas.vue'
import ZonaFeedback from '@/components/ZonaFeedback.vue'
import CrewPanel from '@/components/CrewPanel.vue'
import MissionHud from '@/components/MissionHud.vue'
import VideoPanel from '@/components/VideoPanel.vue'
import { iniciarMovimiento, detenerMovimiento } from '@/services/movimiento'
import { socket } from '@/services/socket'
import { useUserStore } from '@/stores/user'
import { enviarMedia } from '@/services/media'
import { aplicarEstadoMediaLocal, iniciarWebRTC, detenerWebRTC } from '@/services/webrtc'
import AlarmPanel from '@/components/AlarmPanel.vue'
import IntroVideo from '@/components/IntroVideo.vue'
import { useGameStore } from '@/stores/game'
import RepairPanel from '@/components/RepairPanel.vue'

const user = useUserStore()
const game = useGameStore()
const zonaActual = ref('')

const panelActual = ref(null)
function alRecibirPanel(datos) {
  panelActual.value = datos
}
function alIntentarReparar(intento) {
  // TODO (otra historia): socket.emit('client:repairAttempt', intento)
  console.log('[reparar]', intento)
}

const enIntercom = ref(0)
function alCambiarIntercom({ members = [] } = {}) {
  enIntercom.value = members.length
}

function alEntrarZona({ zoneId, name, members }) {
  user.setZone(zoneId)
  zonaActual.value = name ?? zoneId
  console.log('[zona] entro en', zoneId, 'ya había:', members)
}
function alSalirZona({ zoneId }) {
  if (user.zoneId === zoneId) {
    user.setZone(null)
    zonaActual.value = ''
    panelActual.value = null
  }
}
function alternarAudio() {
  user.toggleAudio()
  aplicarEstadoMediaLocal() // apaga/enciende los tracks si hay stream
  enviarMedia(user.media.audio, user.media.video)
}
function alternarVideo() {
  user.toggleVideo()
  aplicarEstadoMediaLocal()
  enviarMedia(user.media.audio, user.media.video)
}
function alEntrarOtro({ zoneId, id }) { console.log('[zona]', id, 'entra en', zoneId) }
function alSalirOtro({ zoneId, id }) { console.log('[zona]', id, 'sale de', zoneId) }

onMounted(() => {
  iniciarMovimiento()
  iniciarWebRTC()
  socket.on('zone:entered', alEntrarZona)
  socket.on('intercom:state', alCambiarIntercom)
  socket.on('zone:left', alSalirZona)
  socket.on('zone:member-joined', alEntrarOtro)
  socket.on('zone:member-left', alSalirOtro)
  socket.on('server:panelData', alRecibirPanel)
})

onBeforeUnmount(() => {
  detenerMovimiento()
  detenerWebRTC()
  socket.off('zone:entered', alEntrarZona)
  socket.off('zone:left', alSalirZona)
  socket.off('zone:member-joined', alEntrarOtro)
  socket.off('zone:member-left', alSalirOtro)
  socket.off('intercom:state', alCambiarIntercom)
  socket.off('server:panelData', alRecibirPanel)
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

    <RepairPanel v-if="panelActual" :panel="panelActual" @close="panelActual = null" @attempt="alIntentarReparar" />

    <main style="display: flex; gap: 20px; padding: 20px; font-family: sans-serif">
      <PlazaCanvas />
      <CrewPanel />
      <aside style="
          min-width: 260px;
          background: #1e293b;
          color: white;
          padding: 16px;
          border-radius: 10px;
        ">
        <p><strong>Estás en:</strong> {{ zonaActual || 'Pasillo' }}</p>
        <p v-if="enIntercom > 0"><strong>📞 Intercom:</strong> {{ enIntercom }} conectado(s)</p>
        <div style="display: flex; gap: 8px; margin-bottom: 12px">
          <button @click="alternarAudio">
            {{ user.media.audio ? 'Silenciar' : 'Activar micro' }}
          </button>
          <button @click="alternarVideo">
            {{ user.media.video ? 'Apagar cámara' : 'Activar cámara' }}
          </button>
        </div>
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
</style>
