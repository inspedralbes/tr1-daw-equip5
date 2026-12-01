<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { socket } from '@/services/socket'
import { useUserStore } from '@/stores/user'

const user = useUserStore()
const averias = ref([])
const ultimaAlarma = ref(null)
let timerBanner = null

function alRecibirShipState(datos) {
  if (!datos) return
  if (Array.isArray(datos.averias)) {
    averias.value = datos.averias
  }
}

function alNuevaAveria(datos) {
  const averia = datos?.averia
  if (!averia) return

  if (!averias.value.some((a) => a.id === averia.id)) {
    averias.value = [...averias.value, averia]
  }

  ultimaAlarma.value = averia
  clearTimeout(timerBanner)
  timerBanner = setTimeout(() => {
    ultimaAlarma.value = null
  }, 4000)
}

function alIniciarPartida(datos) {
  averias.value = Array.isArray(datos?.shipState?.averias)
    ? datos.shipState.averias
    : []
  ultimaAlarma.value = null
}

onMounted(() => {
  socket.on('server:shipState', alRecibirShipState)
  socket.on('server:breakdown', alNuevaAveria)
  socket.on('game:started', alIniciarPartida)
})

onUnmounted(() => {
  clearTimeout(timerBanner)
  socket.off('server:shipState', alRecibirShipState)
  socket.off('server:breakdown', alNuevaAveria)
  socket.off('game:started', alIniciarPartida)
})
</script>

<template>
  <!-- Banner emergente cuando salta una avería nueva -->
  <Transition name="alerta-pop">
    <div v-if="ultimaAlarma" class="alerta-emergente" role="alert" aria-live="assertive">
      <svg class="icono-alerta" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
        <line x1="12" x2="12" y1="9" y2="13" />
        <line x1="12" x2="12.01" y1="17" y2="17" />
      </svg>
      <span>
        Avería detectada en <strong>{{ ultimaAlarma.nombre }}</strong>: {{ ultimaAlarma.tipo }}
      </span>
    </div>
  </Transition>

  <section v-if="averias.length > 0" class="panel-alarmas" aria-label="Alarmas activas de la nave">
    <div class="alarmas-cabecera">
      <div class="cabecera-izq">
        <svg class="icono-alerta" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
          <line x1="12" x2="12" y1="9" y2="13" />
          <line x1="12" x2="12.01" y1="17" y2="17" />
        </svg>
        <h3>Alertas activas ({{ averias.length }})</h3>
      </div>
      <span class="subtexto">Fuga de O₂ en curso</span>
    </div>

    <ul class="lista-alarmas">
      <li
        v-for="av in averias"
        :key="av.id"
        class="item-alarma"
        :class="{ 'en-esta-sala': user.zoneId === av.zoneId }"
      >
        <div class="alarma-info">
          <div class="alarma-sala">
            <svg class="icono-pin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            <strong>{{ av.nombre }}</strong>
            <span v-if="user.zoneId === av.zoneId" class="badge-aqui">Estás aquí</span>
          </div>
          <p class="alarma-tipo">{{ av.tipo }}</p>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.panel-alarmas {
  background: #1e293b;
  color: #f8fafc;
  border: 2px solid #ef4444;
  border-radius: 10px;
  padding: 12px 16px;
  margin: 14px 20px 0;
  font-family: sans-serif;
}

.alarmas-cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}

.cabecera-izq {
  display: flex;
  align-items: center;
  gap: 8px;
}

.cabecera-izq h3 {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 700;
  color: #fca5a5;
}

.subtexto {
  font-size: 0.78rem;
  color: #fbbf24;
  font-weight: 600;
}

.lista-alarmas {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 8px;
}

.item-alarma {
  background: #0f172a;
  border: 1px solid rgba(239, 68, 68, 0.45);
  border-radius: 8px;
  padding: 8px 12px;
}

.item-alarma.en-esta-sala {
  border-color: #fbbf24;
  background: rgba(245, 158, 11, 0.12);
}

.alarma-sala {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #f8fafc;
  font-size: 0.9rem;
}

.badge-aqui {
  margin-left: auto;
  font-size: 0.7rem;
  font-weight: 700;
  color: #fbbf24;
  background: rgba(245, 158, 11, 0.18);
  border: 1px solid rgba(251, 191, 36, 0.4);
  border-radius: 999px;
  padding: 1px 7px;
}

.alarma-tipo {
  margin: 3px 0 0 18px;
  font-size: 0.8rem;
  color: #cbd5e1;
}

.icono-alerta {
  width: 17px;
  height: 17px;
  color: #f87171;
  flex-shrink: 0;
}

.icono-pin {
  width: 13px;
  height: 13px;
  color: #f87171;
  flex-shrink: 0;
}

.alerta-emergente {
  position: fixed;
  top: 20px;
  left: 50%;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: rgba(15, 23, 42, 0.96);
  color: #f8fafc;
  border: 2px solid #ef4444;
  border-radius: 999px;
  padding: 10px 20px;
  font-family: sans-serif;
  font-size: 0.9rem;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
  z-index: 1000;
  pointer-events: none;
}

.alerta-pop-enter-active,
.alerta-pop-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}

.alerta-pop-enter-from,
.alerta-pop-leave-to {
  opacity: 0;
  transform: translate(-50%, -10px);
}
</style>