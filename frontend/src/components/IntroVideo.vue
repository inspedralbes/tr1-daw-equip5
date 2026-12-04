<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { socket } from '@/services/socket'

const emit = defineEmits(['cerrar'])

const videoEl = ref(null)
const conSonido = ref(false)
const yaVotado = ref(false)
const progreso = ref({ count: 0, total: 1 })

function activarSonido() {
  if (!videoEl.value) return
  videoEl.value.muted = false
  conSonido.value = true
}

function votarSaltar() {
  if (yaVotado.value) return
  yaVotado.value = true
  socket.emit('intro:skip')
}

function alProgresoSkip(datos) {
  progreso.value = datos
  if (datos.count >= datos.total) emit('cerrar')
}

function alTeclear(evento) {
  if (evento.code === 'Space') {
    evento.preventDefault()
    votarSaltar()
  }
}

onMounted(() => {
  window.addEventListener('keydown', alTeclear)
  socket.on('intro:skip-progress', alProgresoSkip)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', alTeclear)
  socket.off('intro:skip-progress', alProgresoSkip)
})
</script>

<template>
  <div class="intro" role="dialog" aria-modal="true" aria-label="Vídeo de introducción de la misión">
    <video
      ref="videoEl"
      src="/assets/videos/introduccion.mp4"
      class="intro-video"
      autoplay
      muted
      playsinline
      @ended="emit('cerrar')"
    />

    <button v-if="!conSonido" type="button" class="btn sonido" @click="activarSonido">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
        <path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
      </svg>
      Activar sonido
    </button>

    <div class="salto" role="status">
      <template v-if="yaVotado">
        Esperando a los demás… <strong>{{ progreso.count }}/{{ progreso.total }}</strong>
      </template>
      <template v-else>
        Pulsa <kbd class="tecla-atajo">Espacio</kbd> para saltar la introducción
        <strong>{{ progreso.count }}/{{ progreso.total }}</strong>
      </template>
    </div>
  </div>
</template>

<style scoped>
.intro {
  position: fixed;
  inset: 0;
  z-index: var(--capa-intro);
  display: grid;
  place-items: center;
  background: #000;
}

.intro-video {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.sonido {
  position: absolute;
  top: var(--sp-4);
  right: var(--sp-4);
}

.salto {
  position: absolute;
  right: var(--sp-4);
  bottom: var(--sp-4);
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--sp-2);
  max-width: calc(100% - var(--sp-6));
  padding: var(--sp-2) var(--sp-4);
  background: rgb(16 27 42 / 92%);
  border: var(--borde);
  border-radius: var(--radio-2);
  font-size: var(--texto-sm);
}

.salto strong {
  font-variant-numeric: tabular-nums;
  color: var(--c-cian);
}
</style>
