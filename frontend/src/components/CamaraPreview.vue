<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'

const emit = defineEmits(['listo', 'denegado'])

const videoEl = ref(null)
const estado = ref('cargando')
const tieneVideo = ref(false)
const tieneAudio = ref(false)
const micActivo = ref(true)
const camActiva = ref(true)

let stream = null
let montado = true


const ESTADO_POR_ERROR = {
  NotAllowedError: 'denegado', 
  SecurityError: 'denegado',
  NotFoundError: 'sin-dispositivos', 
  OverconstrainedError: 'sin-dispositivos',
  NotReadableError: 'ocupado', 
}

const puedeReintentar = computed(() =>
  ['denegado', 'sin-dispositivos', 'ocupado', 'error'].includes(estado.value),
)


async function pedirMedia() {
  const medios = navigator.mediaDevices
  try {
    return await medios.getUserMedia({ video: true, audio: true })
  } catch (error) {
    if (error.name !== 'NotFoundError') throw error
    try {
      return await medios.getUserMedia({ audio: true })
    } catch {
      // sigue: probamos solo con la cámara
    }
    return await medios.getUserMedia({ video: true })
  }
}

async function iniciar() {
  // getUserMedia solo existe con HTTPS o en localhost
  if (!navigator.mediaDevices?.getUserMedia) {
    estado.value = 'no-soportado'
    emit('denegado', 'no-soportado')
    return
  }

  try {
    const obtenido = await pedirMedia()

    if (!montado) {
      obtenido.getTracks().forEach((pista) => pista.stop())
      return
    }

    stream = obtenido
    tieneVideo.value = obtenido.getVideoTracks().length > 0
    tieneAudio.value = obtenido.getAudioTracks().length > 0
    estado.value = 'activo'
    videoEl.value.srcObject = stream
    emit('listo', stream)
  } catch (error) {
    estado.value = ESTADO_POR_ERROR[error.name] ?? 'error'
    emit('denegado', error.name)
  }
}

function reintentar() {
  estado.value = 'cargando'
  iniciar()
}

function alternarMic() {
  micActivo.value = !micActivo.value
  stream?.getAudioTracks().forEach((pista) => {
    pista.enabled = micActivo.value
  })
}

function alternarCam() {
  camActiva.value = !camActiva.value
  stream?.getVideoTracks().forEach((pista) => {
    pista.enabled = camActiva.value
  })
}

function detener() {
  montado = false
  stream?.getTracks().forEach((pista) => pista.stop())
  stream = null
}

onMounted(iniciar)
onBeforeUnmount(detener)
</script>

<template>
  <div class="previsualizacion">
    <div class="marco" :class="{ activo: estado === 'activo' && tieneVideo }">
      <video v-show="estado === 'activo' && tieneVideo" ref="videoEl" autoplay muted playsinline />
      <div v-if="!(estado === 'activo' && tieneVideo)" class="sin-imagen" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
          <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
          <rect x="2" y="6" width="14" height="12" rx="2" />
        </svg>
      </div>
      <span v-if="estado === 'activo'" class="rotulo">Vista previa</span>
    </div>

    <div class="estado" role="status">
      <p v-if="estado === 'cargando'">Pidiendo permiso de cámara y micrófono…</p>

      <p v-else-if="estado === 'denegado'" class="aviso">
        El acceso a la cámara y al micrófono está bloqueado. Puedes permitirlo desde el candado de
        la barra de direcciones y pulsar «Reintentar», o embarcar sin ellos.
      </p>
      <p v-else-if="estado === 'sin-dispositivos'" class="aviso">
        No se ha encontrado ninguna cámara ni micrófono. Puedes embarcar sin ellos.
      </p>
      <p v-else-if="estado === 'ocupado'" class="aviso">
        Otra aplicación está usando la cámara o el micrófono. Ciérrala y pulsa «Reintentar», o
        embarca sin ellos.
      </p>
      <p v-else-if="estado === 'no-soportado'" class="aviso">
        Este navegador no permite usar cámara ni micrófono (hace falta HTTPS o localhost). Puedes
        embarcar sin ellos.
      </p>
      <p v-else-if="estado === 'error'" class="aviso">
        No se ha podido acceder a la cámara ni al micrófono. Puedes embarcar sin ellos.
      </p>

      <template v-else-if="estado === 'activo'">
        <p v-if="!tieneVideo" class="aviso">No se ha encontrado cámara: solo se usará el micrófono.</p>
        <p v-if="!tieneAudio" class="aviso">No se ha encontrado micrófono: solo se usará la cámara.</p>
      </template>
    </div>

    <button v-if="puedeReintentar" type="button" class="btn" @click="reintentar">Reintentar</button>

    <div v-if="estado === 'activo'" class="controles" role="group" aria-label="Probar cámara y micrófono">
      <button
        v-if="tieneAudio"
        type="button"
        class="btn"
        :class="{ apagado: !micActivo }"
        :aria-pressed="micActivo"
        @click="alternarMic"
      >
        {{ micActivo ? 'Silenciar micro' : 'Activar micro' }}
      </button>
      <button
        v-if="tieneVideo"
        type="button"
        class="btn"
        :class="{ apagado: !camActiva }"
        :aria-pressed="camActiva"
        @click="alternarCam"
      >
        {{ camActiva ? 'Apagar cámara' : 'Encender cámara' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.previsualizacion {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}

.marco {
  position: relative;
  overflow: hidden;
  aspect-ratio: 4 / 3;
  background: var(--c-fondo-hundido);
  border: var(--borde);
  border-radius: var(--radio-1);
}

.marco.activo {
  border-color: var(--c-cian);
}

video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transform: scaleX(-1);
}

.sin-imagen {
  display: grid;
  place-items: center;
  height: 100%;
  color: var(--c-texto-3);
}

.sin-imagen svg {
  width: 48px;
  height: 48px;
}

.rotulo {
  position: absolute;
  left: var(--sp-2);
  bottom: var(--sp-2);
  padding: 2px var(--sp-2);
  background: rgb(11 20 32 / 88%);
  border-radius: var(--radio-1);
  font-size: var(--texto-xs);
  font-weight: 700;
}

.estado p {
  font-size: var(--texto-sm);
  color: var(--c-texto-2);
}

.estado .aviso {
  padding: var(--sp-2) var(--sp-3);
  border: 1px solid var(--c-ambar);
  border-radius: var(--radio-1);
  background: var(--c-ambar-suave);
  color: var(--c-texto);
}

.controles {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--sp-2);
}

.controles .btn {
  font-size: var(--texto-xs);
}

.btn.apagado {
  border-color: var(--c-ambar);
  background: var(--c-ambar-suave);
  color: var(--c-ambar);
}
</style>
