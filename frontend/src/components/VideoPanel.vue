<script setup>
import { useCallStore } from '@/stores/call'

const callStore = useCallStore()

const vStream = {
  mounted(el, binding) {
    el.srcObject = binding.value || null
  },
  updated(el, binding) {
    if (el.srcObject !== binding.value) el.srcObject = binding.value || null
  },
}
</script>

<template>
  <div class="video-panel">
    <p v-if="callStore.permission === 'denied'" class="aviso">
      Cámara/micrófono bloqueados: los demás tripulantes no podrán verte ni oírte.
    </p>

    <video
      v-if="callStore.localStream"
      v-stream="callStore.localStream"
      class="video video-propio"
      autoplay
      muted
      playsinline
    />

    <p v-if="!callStore.isInCall" class="aviso">No hay nadie más en esta sala.</p>

    <div v-for="peer in callStore.peerList" :key="peer.id" class="video-remoto">
      <video
        v-if="peer.stream"
        v-stream="peer.stream"
        class="video"
        autoplay
        playsinline
      />
      <p v-else class="aviso">Conectando…</p>
    </div>
  </div>
</template>

<style scoped>
.video-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.video {
  width: 100%;
  border-radius: 8px;
  background: #000;
}

.video-propio {
  transform: scaleX(-1);
}

.aviso {
  font-size: 0.9rem;
  opacity: 0.85;
}
</style>
