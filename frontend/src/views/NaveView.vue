<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import PlazaCanvas from '@/components/PlazaCanvas.vue'
import ZonaFeedback from '@/components/ZonaFeedback.vue'
import { iniciarMovimiento, detenerMovimiento } from '@/services/movimiento'
import { socket } from '@/services/socket'
import { useUserStore } from '@/stores/user'
import { enviarMedia } from '@/services/media'
import { aplicarEstadoMediaLocal } from '@/services/webrtc'
import CrewPanel from '@/components/CrewPanel.vue'

const user = useUserStore()
const elementosMapa = ref([])
const zonaActual = ref('')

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
  socket.on('zone:entered', alEntrarZona)
  socket.on('intercom:state', alCambiarIntercom)
  socket.on('zone:left', alSalirZona)
  socket.on('zone:member-joined', alEntrarOtro)
  socket.on('zone:member-left', alSalirOtro)
})

onBeforeUnmount(() => {
  detenerMovimiento()
  socket.off('zone:entered', alEntrarZona)
  socket.off('zone:left', alSalirZona)
  socket.off('zone:member-joined', alEntrarOtro)
  socket.off('zone:member-left', alSalirOtro)
  socket.off('intercom:state', alCambiarIntercom)
})
</script>

<template>
  <div class="vista-nave">
    <ZonaFeedback />
    <main style="display: flex; gap: 20px; padding: 20px; font-family: sans-serif">
      <PlazaCanvas @mapa-cargado="elementosMapa = $event" />
      <CrewPanel />
      <aside
        style="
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
        <h3>Objetos del mapa</h3>
        <p v-if="elementosMapa.length === 0">Cargando el mapa…</p>
        <ul>
          <li v-for="(el, i) in elementosMapa" :key="i" style="margin-bottom: 8px">
            <strong>[{{ el.tipo }}]</strong> {{ el.nombre }}
            <span v-if="el.jugadores !== undefined"> &middot; Jugadores: {{ el.jugadores }}</span>
          </li>
        </ul>
      </aside>
    </main>
  </div>
</template>

<style scoped>
.vista-nave {
  width: 100vw;
  margin-left: calc(50% - 50vw);
}
</style>
