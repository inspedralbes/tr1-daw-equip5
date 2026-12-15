<script setup>
import { useCallStore } from '@/stores/call'
import { useUserStore } from '@/stores/user'
import { usePlayersStore } from '@/stores/players'
import { enviarMedia } from '@/services/media'
import { aplicarEstadoMediaLocal, detenerWebRTC, reintentarMedia, reintentarPeer } from '@/services/webrtc'
import { socket } from '@/services/socket'

const callStore = useCallStore()
const user = useUserStore()
const players = usePlayersStore()

const vStream = {
  mounted(el, binding) {
    el.srcObject = binding.value || null
  },
  updated(el, binding) {
    if (el.srcObject !== binding.value) el.srcObject = binding.value || null
  },
}

function nombrePeer(id) {
  const p = players.getById(id)
  return p?.name || p?.nombre || `Tripulante ${String(id).slice(0, 4)}`
}

function alternarAudio() {
  user.toggleAudio()
  aplicarEstadoMediaLocal()
  enviarMedia(user.media.audio, user.media.video)
}

function alternarVideo() {
  user.toggleVideo()
  aplicarEstadoMediaLocal()
  enviarMedia(user.media.audio, user.media.video)
}

function salirDeLlamada() {
  if (callStore.groupId) {
    socket.emit('rtc:leave', { groupId: callStore.groupId })
  }
  detenerWebRTC()
  callStore.leaveCall()
}

function reintentarCamara() {
  reintentarMedia()
}
</script>

<template>
  <div class="video-panel">
    <p v-if="callStore.permission === 'denied'" class="aviso aviso-bloqueado" role="status">
      Cámara/micrófono bloqueados: los demás tripulantes no podrán verte ni oírte.
    </p>
    <p v-else-if="callStore.permission === 'unavailable'" class="aviso aviso-bloqueado" role="status">
      Este navegador no permite usar cámara ni micrófono aquí (hace falta HTTPS o localhost).
    </p>
    <p v-else-if="callStore.permission === 'error'" class="aviso aviso-bloqueado" role="status">
      No se ha podido acceder a la cámara/micrófono ahora mismo (puede que otra app la esté usando).
      <button type="button" class="btn" @click="reintentarCamara">Reintentar</button>
    </p>

    <!-- Controles de privacidad: el estado se ve en el texto y en el color -->
    <div class="controles" role="group" aria-label="Controles de audio y vídeo">
      <button
        type="button"
        class="btn control"
        :class="{ apagado: !user.media.audio }"
        :disabled="callStore.permission === 'denied'"
        :aria-pressed="user.media.audio"
        :title="user.media.audio ? 'Silenciar micrófono' : 'Activar micrófono'"
        @click="alternarAudio"
      >
        <svg
          v-if="user.media.audio"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          aria-hidden="true"
        >
          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" x2="12" y1="19" y2="22" />
        </svg>
        <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <line x1="2" x2="22" y1="2" y2="22" />
          <path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2" />
          <path d="M5 10v2a7 7 0 0 0 12 5" />
          <path d="M15 9.34V5a3 3 0 0 0-5.68-1.33" />
          <path d="M9 9v3a3 3 0 0 0 5.12 2.12" />
          <line x1="12" x2="12" y1="19" y2="22" />
        </svg>
        <span>{{ user.media.audio ? 'Micro activo' : 'Micro silenciado' }}</span>
      </button>

      <button
        type="button"
        class="btn control"
        :class="{ apagado: !user.media.video }"
        :disabled="callStore.permission === 'denied'"
        :aria-pressed="user.media.video"
        :title="user.media.video ? 'Apagar cámara' : 'Activar cámara'"
        @click="alternarVideo"
      >
        <svg
          v-if="user.media.video"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          aria-hidden="true"
        >
          <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
          <rect x="2" y="6" width="14" height="12" rx="2" />
        </svg>
        <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M10.66 6H14a2 2 0 0 1 2 2v2.5l5.248-3.062A.5.5 0 0 1 22 7.87v8.196" />
          <path d="M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2l10 10Z" />
          <line x1="2" x2="22" y1="2" y2="22" />
        </svg>
        <span>{{ user.media.video ? 'Cámara activa' : 'Cámara apagada' }}</span>
      </button>

      <button
        v-if="callStore.isInCall || callStore.groupId"
        type="button"
        class="btn btn-peligro control control-salir"
        @click="salirDeLlamada"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path
            d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"
          />
          <line x1="22" x2="2" y1="2" y2="22" />
        </svg>
        <span>Salir de la llamada</span>
      </button>
    </div>

    <div class="videos">
      <!-- Vídeo local -->
      <div v-if="callStore.localStream" class="tarjeta">
        <video
          v-show="user.media.video"
          v-stream="callStore.localStream"
          class="video video-propio"
          autoplay
          muted
          playsinline
        />
        <div v-if="!user.media.video" class="sin-video">
          <span class="inicial">{{ (user.name || 'T').charAt(0).toUpperCase() }}</span>
          <small>Cámara apagada</small>
        </div>
        <span class="rotulo">
          {{ user.name || 'Tú' }} (Tú)
          <span v-if="!user.media.audio" class="rotulo-mute">· Silenciado</span>
        </span>
      </div>

      <!-- Vídeos remotos -->
      <div v-for="peer in callStore.peerList" :key="peer.id" class="tarjeta tarjeta-remota">
        <video v-if="peer.stream" v-stream="peer.stream" class="video" autoplay playsinline />
        <div v-else-if="peer.connectionState === 'failed'" class="sin-video">
          <span class="inicial">{{ nombrePeer(peer.id).charAt(0).toUpperCase() }}</span>
          <small>No se ha podido conectar</small>
          <button type="button" class="btn" @click="reintentarPeer(peer.id)">Reintentar</button>
        </div>
        <div v-else-if="peer.connectionState === 'connected'" class="sin-video">
          <span class="inicial">{{ nombrePeer(peer.id).charAt(0).toUpperCase() }}</span>
          <small>Sin cámara ni micro</small>
        </div>
        <div v-else class="sin-video">
          <span class="inicial">{{ nombrePeer(peer.id).charAt(0).toUpperCase() }}</span>
          <small>Conectando…</small>
        </div>
        <span class="rotulo">{{ nombrePeer(peer.id) }}</span>
      </div>
    </div>

    <p v-if="!callStore.isInCall" class="aviso">No hay nadie más en esta sala.</p>
  </div>
</template>

<style scoped>
.video-panel {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}

.controles {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--sp-2);
}

.control {
  padding: var(--sp-2);
  font-size: var(--texto-xs);
}

.control.apagado {
  border-color: var(--c-ambar);
  background: var(--c-ambar-suave);
  color: var(--c-ambar);
}

.control-salir {
  grid-column: 1 / -1;
}

.videos {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--sp-2);
}

.tarjeta {
  position: relative;
  overflow: hidden;
  aspect-ratio: 16 / 9;
  background: var(--c-fondo-hundido);
  border: 1px solid var(--c-borde);
  border-radius: var(--radio-1);
}

.tarjeta-remota {
  outline: 3px solid gold;
}

.video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  background: #000;
}

.video-propio {
  transform: scaleX(-1);
}

.sin-video {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--sp-2);
  height: 100%;
  color: var(--c-texto-3);
  font-size: var(--texto-xs);
}

.inicial {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border: 1px solid var(--c-borde-control);
  border-radius: 50%;
  background: var(--c-superficie);
  color: var(--c-texto);
  font-weight: 700;
}

.rotulo {
  position: absolute;
  left: var(--sp-2);
  bottom: var(--sp-2);
  max-width: calc(100% - var(--sp-4));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 2px var(--sp-2);
  background: rgb(11 20 32 / 88%);
  border-radius: var(--radio-1);
  font-size: var(--texto-xs);
  font-weight: 700;
}

.rotulo-mute {
  color: var(--c-ambar);
}

.aviso {
  font-size: var(--texto-sm);
  color: var(--c-texto-3);
}

.aviso-bloqueado {
  padding: var(--sp-2) var(--sp-3);
  border: 1px solid var(--c-ambar);
  border-radius: var(--radio-1);
  background: var(--c-ambar-suave);
  color: var(--c-ambar);
}

/* En pantallas apiladas (tableta) los vídeos caben de dos en dos */
@media (min-width: 600px) and (max-width: 960px) {
  .videos {
    grid-template-columns: 1fr 1fr;
  }
}
</style>
