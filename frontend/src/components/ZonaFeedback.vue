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
  mostrarToast(`Has entrado en: ${etiqueta}`)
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
  <div class="sala">
    <span class="etiqueta-consola">Sala actual</span>
    <strong class="sala-valor" :class="{ 'en-sala': zonaActual }">
      <svg
        v-if="zonaActual"
        class="icono-zona"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        aria-hidden="true"
      >
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
      <svg
        v-else
        class="icono-zona"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
      </svg>
      <span>{{ zonaActual || 'Pasillo' }}</span>
    </strong>

    <!-- Aviso breve del cambio de sala: en la barra, sin tapar el mapa -->
    <Transition name="aviso">
      <span v-if="toast" class="sala-aviso" role="status">{{ toast }}</span>
    </Transition>
  </div>
</template>

<style scoped>
.sala {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--sp-2) var(--sp-3);
  min-width: 0;
}

.sala-valor {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  font-size: var(--texto-lg);
  font-weight: 700;
  color: var(--c-texto-2);
}

.sala-valor.en-sala {
  color: var(--c-texto);
}

.icono-zona {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  color: var(--c-texto-3);
}

.en-sala .icono-zona {
  color: var(--c-cian);
}

.sala-aviso {
  font-size: var(--texto-sm);
  color: var(--c-cian);
}

.aviso-enter-active,
.aviso-leave-active {
  transition: opacity var(--t-media);
}

.aviso-enter-from,
.aviso-leave-to {
  opacity: 0;
}
</style>
