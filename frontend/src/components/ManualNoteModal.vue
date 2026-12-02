<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { socket } from '@/services/socket'
import { useUserStore } from '@/stores/user'

const user = useUserStore()

const averias = ref([])
const notaLeida = ref(null) // { spawnId, salaAfectada, tituloAveria, instrucciones }
const avisoAyuda = ref(null)
let timerAyuda = null

const notaEnSalaActual = computed(() => {
  if (!user.zoneId) return null
  const av = averias.value.find((a) => a.manualNote?.zoneId === user.zoneId)
  return av ? { averia: av, note: av.manualNote } : null
})

function abrirManual(note) {
  socket.emit('client:readManual', { spawnId: note.spawnId }, (res) => {
    if (res?.ok && res.note) {
      notaLeida.value = res.note
    }
  })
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

onMounted(() => {
  socket.on('server:shipState', alRecibirShipState)
  socket.on('server:helpRequested', alRecibirPeticionAyuda)
})

onUnmounted(() => {
  clearTimeout(timerAyuda)
  socket.off('server:shipState', alRecibirShipState)
  socket.off('server:helpRequested', alRecibirPeticionAyuda)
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

  <div v-if="notaEnSalaActual && notaLeida?.spawnId !== notaEnSalaActual.note.spawnId" class="banner-manual">
    <div class="manual-info">
      <strong>Manual encontrado: {{ notaEnSalaActual.note.label }}</strong>
      <span>Contiene los datos para reparar <strong>{{ notaEnSalaActual.averia.nombre }}</strong> (bloqueará tu acceso a esa reparación).</span>
    </div>
    <button type="button" class="btn-leer" @click="abrirManual(notaEnSalaActual.note)">
      Consultar manual
    </button>
  </div>

  <aside v-if="notaLeida" class="tarjeta-apuntes" aria-label="Datos del manual técnico">
    <div class="apuntes-cabecera">
      <strong>Manual: {{ notaLeida.salaAfectada }}</strong>
      <span class="tag-bloqueo">Solo lectura</span>
    </div>
    <p class="apuntes-titulo">{{ notaLeida.tituloAveria }}</p>
    <div class="apuntes-codigo">{{ notaLeida.instrucciones }}</div>
    <small class="apuntes-nota">
      Pide ayuda a un compañero en el panel de tripulación o por cámara para que ejecute la reparación.
    </small>
  </aside>
</template>

<style scoped>
.banner-manual {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: #1e293b;
  border: 2px solid #38bdf8;
  color: #f8fafc;
  border-radius: 10px;
  padding: 10px 16px;
  margin: 12px 20px 0;
  font-family: sans-serif;
}

.manual-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 0.85rem;
}

.manual-info strong {
  color: #7dd3fc;
}

.btn-leer {
  background: #0284c7;
  color: #ffffff;
  border: none;
  border-radius: 6px;
  padding: 8px 14px;
  font-weight: 700;
  font-size: 0.82rem;
  cursor: pointer;
  white-space: nowrap;
}

.btn-leer:hover {
  background: #0369a1;
}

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

.apuntes-titulo {
  margin: 0 0 8px;
  font-size: 0.82rem;
  color: #94a3b8;
}

.apuntes-codigo {
  background: #1e293b;
  border: 1px solid #334155;
  border-radius: 6px;
  padding: 8px 12px;
  font-family: monospace;
  font-size: 0.92rem;
  color: #34d399;
  margin-bottom: 6px;
}

.apuntes-nota {
  color: #cbd5e1;
  font-size: 0.78rem;
}

.banner-ayuda {
  position: fixed;
  top: 20px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  background: #0f172a;
  border: 2px solid #10b981;
  color: #f8fafc;
  border-radius: 999px;
  padding: 10px 18px;
  font-family: sans-serif;
  font-size: 0.88rem;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
  z-index: 1050;
}

.btn-cerrar {
  background: transparent;
  border: 1px solid #334155;
  color: #94a3b8;
  border-radius: 999px;
  padding: 2px 8px;
  font-size: 0.75rem;
  cursor: pointer;
}
</style>