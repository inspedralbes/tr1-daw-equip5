<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { socket } from '@/services/socket'
import { useUserStore } from '@/stores/user'

const user = useUserStore()

const averias = ref([])
const notaLeida = ref(null) // { spawnId, averiaId, salaAfectada, tituloAveria, instrucciones }
const avisoAyuda = ref(null)
let timerAyuda = null

const notaEnSalaActual = computed(() => {
  if (!user.zoneId) return null
  const av = averias.value.find((a) => a.manualNote && a.manualNote.zoneId === user.zoneId)
  return av ? { averia: av, note: av.manualNote } : null
})

function abrirManual(note) {
  socket.emit('client:readManual', { spawnId: note.spawnId }, (res) => {
    if (res?.ok && res.note) {
      notaLeida.value = res.note
    }
  })
}

function intentarAbrirManual() {
  if (notaEnSalaActual.value && !notaLeida.value) {
    abrirManual(notaEnSalaActual.value.note)
  }
}

function alRecibirShipState(datos) {
  if (!Array.isArray(datos?.averias)) return
  averias.value = datos.averias

  if (
    notaLeida.value &&
    !datos.averias.some((a) => a.id === notaLeida.value.averiaId)
  ) {
    notaLeida.value = null
  }
}

function alRecibirPeticionAyuda(datos) {
  avisoAyuda.value = datos
  clearTimeout(timerAyuda)
  timerAyuda = setTimeout(() => {
    avisoAyuda.value = null
  }, 6000)
}

function alPulsarTeclaNota(e) {
  if ((e.key === 'f' || e.key === 'F') && e.target.tagName !== 'INPUT') {
    intentarAbrirManual()
  }
}

onMounted(() => {
  socket.on('server:shipState', alRecibirShipState)
  socket.on('server:helpRequested', alRecibirPeticionAyuda)
  window.addEventListener('keydown', alPulsarTeclaNota)
})

onUnmounted(() => {
  clearTimeout(timerAyuda)
  socket.off('server:shipState', alRecibirShipState)
  socket.off('server:helpRequested', alRecibirPeticionAyuda)
  window.removeEventListener('keydown', alPulsarTeclaNota)
})
</script>

<template>
  <Transition name="pop">
    <div v-if="avisoAyuda" class="banner-ayuda" role="alert">
      <strong>{{ avisoAyuda.fromName }}</strong> necesita ayuda
      <span v-if="avisoAyuda.zoneId">en <strong>{{ avisoAyuda.zoneId }}</strong></span>
      <button type="button" class="btn-cerrar" @click="avisoAyuda = null">Cerrar</button>
    </div>
  </Transition>

  <Transition name="fade">
    <button 
      v-if="notaEnSalaActual && notaLeida?.spawnId !== notaEnSalaActual.note.spawnId" 
      class="prompt-interaccion manual-prompt"
      @click="intentarAbrirManual"
    >
      <span class="tecla-f">F</span> Leer {{ notaEnSalaActual.note.label }}
    </button>
  </Transition>

  <aside v-if="notaLeida" class="tarjeta-apuntes" aria-label="Datos del manual técnico">
    <div class="apuntes-cabecera">
      <strong>Manual: {{ notaLeida.salaAfectada }}</strong>
      <span class="tag-bloqueo">Solo lectura</span>
    </div>
    <p class="apuntes-titulo">{{ notaLeida.tituloAveria }}</p>
    <div class="apuntes-codigo">{{ notaLeida.instrucciones }}</div>
    <small class="apuntes-nota">
      Pide ayuda a un compañero o guíale por cámara para que ejecute la reparación.
    </small>
  </aside>
</template>

<style scoped>
/* Los mismos estilos que ya tenías, pero cambiamos .tecla-e por .tecla-f */
.tarjeta-apuntes {
  background: #0f172a;
  border: 2px solid #38bdf8;
  color: #f8fafc;
  border-radius: 10px;
  padding: 12px 16px;
  margin: 12px 20px 0;
  font-family: sans-serif;
}

.apuntes-cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
}

.tag-bloqueo {
  font-size: 0.72rem;
  font-weight: 700;
  color: #fbbf24;
  background: rgba(245, 158, 11, 0.16);
  border: 1px solid rgba(251, 191, 36, 0.4);
  border-radius: 999px;
  padding: 1px 8px;
}

.apuntes-titulo { margin: 0 0 8px; font-size: 0.82rem; color: #94a3b8; }
.apuntes-codigo {
  background: #1e293b; border: 1px solid #334155; border-radius: 6px;
  padding: 8px 12px; font-family: monospace; font-size: 0.92rem;
  color: #34d399; margin-bottom: 6px;
}
.apuntes-nota { color: #cbd5e1; font-size: 0.78rem; }

.banner-ayuda {
  position: fixed; top: 20px; left: 50%; transform: translateX(-50%);
  display: flex; align-items: center; gap: 10px;
  background: #0f172a; border: 2px solid #10b981; color: #f8fafc;
  border-radius: 999px; padding: 10px 18px; font-family: sans-serif;
  font-size: 0.88rem; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5); z-index: 1050;
}

.btn-cerrar {
  background: transparent; border: 1px solid #334155; color: #94a3b8;
  border-radius: 999px; padding: 2px 8px; font-size: 0.75rem; cursor: pointer;
}

.prompt-interaccion {
  position: fixed; bottom: 60px; left: 50%; transform: translateX(-50%);
  display: flex; align-items: center; gap: 12px;
  background: rgba(15, 23, 42, 0.9); color: #f8fafc;
  border: 2px solid #38bdf8; border-radius: 999px;
  padding: 8px 24px 8px 8px; font-family: sans-serif;
  font-size: 1rem; font-weight: 700; cursor: pointer;
  box-shadow: 0 10px 25px rgba(0,0,0,0.5); z-index: 500;
}

.prompt-interaccion:hover {
  background: #0f172a; transform: translateX(-50%) scale(1.05);
}

.tecla-f {
  background: #38bdf8; color: #082f49; border-radius: 50%;
  width: 32px; height: 32px; display: flex; align-items: center;
  justify-content: center; font-weight: 900;
}

.fade-enter-active, .fade-leave-active { transition: opacity 0.2s, transform 0.2s; }
.fade-enter-from, .fade-leave-to { opacity: 0; transform: translate(-50%, 20px); }
.pop-enter-active, .pop-leave-active { transition: opacity 0.3s, transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275); }
.pop-enter-from, .pop-leave-to { opacity: 0; transform: translate(-50%, -20px) scale(0.9); }
</style>