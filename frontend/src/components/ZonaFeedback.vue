<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { socket } from '@/services/socket'
import { useUserStore } from '@/stores/user'

const user = useUserStore()

const zonaActual = ref('')
const toast = ref('')
let temporizadorToast = null

const NOMBRES_ZONA = {
  reactor: 'Reactor',
  puente: 'Puente',
  'soporte-vital': 'Soporte vital',
  motores: 'Motores',
  comunicaciones: 'Comunicaciones',
  enfermeria: 'Enfermería',
  'intercom-puente': 'Intercom · Puente',
  'intercom-comunicaciones': 'Intercom · Comunicaciones',
}

function nombreDeZona(zoneId, name) {
  if (name) return name
  return NOMBRES_ZONA[zoneId] || zoneId || 'Pasillo'
}

function mostrarToast(texto) {
  toast.value = texto
  clearTimeout(temporizadorToast)
  temporizadorToast = setTimeout(() => {
    toast.value = ''
  }, 2500)
}

function alEntrarZona(datos) {
  const { zoneId, name } = datos ?? {}
  if (!zoneId) return
  const etiqueta = nombreDeZona(zoneId, name)
  user.setZone(zoneId)
  zonaActual.value = etiqueta
  mostrarToast(`➜ Has entrado en: ${etiqueta}`)
}

function alSalirZona(datos) {
  const { zoneId } = datos ?? {}
  if (!zoneId || user.zoneId === zoneId) {
    const anterior = zonaActual.value
    user.setZone(null)
    zonaActual.value = ''
    if (anterior) mostrarToast(`Has salido de: ${anterior}`)
  }
}

onMounted(() => {
  socket.on('zone:entered', alEntrarZona)
  socket.on('server:zoneEnter', alEntrarZona)
  socket.on('zone:left', alSalirZona)
  socket.on('server:zoneLeave', alSalirZona)
})

onUnmounted(() => {
  clearTimeout(temporizadorToast)
  socket.off('zone:entered', alEntrarZona)
  socket.off('server:zoneEnter', alEntrarZona)
  socket.off('zone:left', alSalirZona)
  socket.off('server:zoneLeave', alSalirZona)
})
</script>

<template>
  <header class="hud-zona" aria-live="polite">
    <div class="hud-bloque">
      <span class="hud-etiqueta">Estás en</span>
      <strong class="hud-valor" :class="{ 'en-sala': zonaActual }">
        {{ zonaActual ? `⚡ ${zonaActual}` : '🚶 Pasillo' }}
      </strong>
    </div>
  </header>

  <Transition name="toast">
    <div v-if="toast" class="zona-toast" role="status" aria-live="polite">
      {{ toast }}
    </div>
  </Transition>
</template>

<style scoped>
.hud-zona {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #1e293b;
  color: #f8fafc;
  border: 2px solid #334155;
  border-radius: 10px;
  padding: 10px 18px;
  margin: 16px 20px 0;
  font-family: sans-serif;
}

.hud-bloque {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.hud-etiqueta {
  font-size: 0.85rem;
  color: #94a3b8;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.hud-valor {
  font-size: 1.15rem;
  color: #cbd5e1;
}

.hud-valor.en-sala {
  color: #34d399;
}

.zona-toast {
  position: fixed;
  bottom: 28px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(15, 23, 42, 0.94);
  color: #f8fafc;
  border: 2px solid #10b981;
  border-radius: 999px;
  padding: 10px 22px;
  font-family: sans-serif;
  font-size: 0.95rem;
  font-weight: 600;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
  pointer-events: none;
  z-index: 1000;
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 10px);
}
</style>
