<script setup>
import { useCallStore } from '@/stores/call'
import { useUserStore } from '@/stores/user'
import { usePlayersStore } from '@/stores/players'
import { enviarMedia } from '@/services/media'
import { aplicarEstadoMediaLocal, detenerWebRTC } from '@/services/webrtc'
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
</script>

<template>
  <div class="video-panel">
    <p v-if="callStore.permission === 'denied'" class="aviso aviso-bloqueado">
      Cámara/micrófono bloqueados: los demás tripulantes no podrán verte ni oírte.
    </p>

    <!-- Barra de controles de privacidad -->
    <div class="controles-llamada" role="group" aria-label="Controles de audio y vídeo">
      <button
        type="button"
        class="btn-control"
        :class="{ 'is-off': !user.media.audio }"
        :disabled="callStore.permission === 'denied'"
        :title="user.media.audio ? 'Silenciar micrófono' : 'Activar micrófono'"
        @click="alternarAudio"
      >
        <svg
          v-if="user.media.audio"
          class="icono"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" x2="12" y1="19" y2="22" />
        </svg>
        <svg
          v-else
          class="icono"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <line x1="2" x2="22" y1="2" y2="22" />
          <path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2" />
          <path d="M5 10v2a7 7 0 0 0 12 5" />
          <path d="M15 9.34V5a3 3 0 0 0-5.68-1.33" />
          <path d="M9 9v3a3 3 0 0 0 5.12 2.12" />
          <line x1="12" x2="12" y1="19" y2="22" />
        </svg>
        <span>{{ user.media.audio ? 'Micro' : 'Mute' }}</span>
      </button>

      <button
        type="button"
        class="btn-control"
        :class="{ 'is-off': !user.media.video }"
        :disabled="callStore.permission === 'denied'"
        :title="user.media.video ? 'Apagar cámara' : 'Activar cámara'"
        @click="alternarVideo"
      >
        <svg
          v-if="user.media.video"
          class="icono"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
          <rect x="2" y="6" width="14" height="12" rx="2" />
        </svg>
        <svg
          v-else
          class="icono"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <path d="M10.66 6H14a2 2 0 0 1 2 2v2.5l5.248-3.062A.5.5 0 0 1 22 7.87v8.196" />
          <path d="M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2l10 10Z" />
          <line x1="2" x2="22" y1="2" y2="22" />
        </svg>
        <span>{{ user.media.video ? 'Cámara' : 'Sin vídeo' }}</span>
      </button>

      <button
        v-if="callStore.isInCall || callStore.groupId"
        type="button"
        class="btn-control btn-colgar"
        title="Salir de la llamada"
        @click="salirDeLlamada"
      >
        <svg
          class="icono"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91" />
          <line x1="22" x2="2" y1="2" y2="22" />
        </svg>
        <span>Salir</span>
      </button>
    </div>

    <!-- Vídeo local -->
    <div v-if="callStore.localStream" class="tarjeta-video">
      <video
        v-show="user.media.video"
        v-stream="callStore.localStream"
        class="video video-propio"
        autoplay
        muted
        playsinline
      />
      <div v-if="!user.media.video" class="camara-apagada">
        <span class="inicial">{{ (user.name || 'T').charAt(0).toUpperCase() }}</span>
        <small>Cámara apagada</small>
      </div>
      <span class="etiqueta-video">
        {{ user.name || 'Tú' }} (Tú){{ !user.media.audio ? ' · Silenciado' : '' }}
      </span>
    </div>

    <p v-if="!callStore.isInCall" class="aviso">No hay nadie más en esta sala.</p>

    <!-- Vídeos remotos -->
    <div v-for="peer in callStore.peerList" :key="peer.id" class="tarjeta-video video-remoto">
      <video
        v-if="peer.stream"
        v-stream="peer.stream"
        class="video"
        autoplay
        playsinline
      />
      <div v-else class="camara-apagada">
        <span class="inicial">{{ nombrePeer(peer.id).charAt(0).toUpperCase() }}</span>
        <small>Conectando…</small>
      </div>
      <span class="etiqueta-video">{{ nombrePeer(peer.id) }}</span>
    </div>
  </div>
</template>

<style scoped>
.video-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.controles-llamada {
  display: flex;
  gap: 6px;
}

.btn-control {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  background: #0f172a;
  color: #e2e8f0;
  border: 1px solid #334155;
  border-radius: 7px;
  padding: 7px 8px;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
}

.btn-control:hover:not(:disabled) {
  border-color: #10b981;
  color: #34d399;
}

.btn-control:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.btn-control.is-off {
  background: rgba(239, 68, 68, 0.14);
  border-color: rgba(239, 68, 68, 0.45);
  color: #fca5a5;
}

.btn-control.btn-colgar {
  background: rgba(239, 68, 68, 0.2);
  border-color: #ef4444;
  color: #fca5a5;
}

.btn-control.btn-colgar:hover {
  background: #dc2626;
  color: #ffffff;
}

.icono {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}

.tarjeta-video {
  position: relative;
  width: 100%;
  border-radius: 8px;
  overflow: hidden;
  background: #0f172a;
  border: 1px solid #334155;
}

.video {
  width: 100%;
  display: block;
  background: #000;
}

.video-propio {
  transform: scaleX(-1);
}

.camara-apagada {
  width: 100%;
  aspect-ratio: 16 / 9;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: #94a3b8;
  font-size: 0.8rem;
}

.inicial {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: #1e293b;
  border: 1px solid #334155;
  color: #f8fafc;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 0.9rem;
}

.etiqueta-video {
  position: absolute;
  left: 6px;
  bottom: 6px;
  background: rgba(15, 23, 42, 0.85);
  color: #f8fafc;
  font-size: 0.72rem;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 4px;
}

.aviso {
  font-size: 0.84rem;
  color: #94a3b8;
  margin: 0;
}

.aviso-bloqueado {
  color: #fca5a5;
}
</style>