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
  <div class="intro-overlay">
    <video
      ref="videoEl"
      src="/assets/videos/introduccion.mp4"
      class="intro-video"
      autoplay
      muted
      playsinline
      @ended="emit('cerrar')"
    />

    <button v-if="!conSonido" type="button" class="boton-sonido" @click="activarSonido">
      🔊 Activar sonido
    </button>

    <div class="aviso-salto">
      <template v-if="yaVotado">
        Esperando a los demás… ({{ progreso.count }}/{{ progreso.total }})
      </template>
      <template v-else>
        Pulsa <strong>Espacio</strong> para saltar la introducción ({{ progreso.count }}/{{ progreso.total }})
      </template>
    </div>
  </div>
</template>

<style scoped>
.intro-overlay {
  position: fixed;
  inset: 0;
  background: #000;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
}

.intro-video {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.boton-sonido {
  position: absolute;
  top: 16px;
  right: 16px;
  padding: 8px 14px;
  border-radius: 8px;
  border: none;
  cursor: pointer;
}

.aviso-salto {
  position: absolute;
  bottom: 16px;
  right: 16px;
  background: rgba(30, 41, 59, 0.85);
  color: white;
  padding: 10px 16px;
  border-radius: 8px;
  font-size: 0.9rem;
}
</style>
