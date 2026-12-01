<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { usePlayersStore } from '@/stores/players'
import { useUserStore } from '@/stores/user'
import { useCallStore } from '@/stores/call'
import { socket } from '@/services/socket'

const players = usePlayersStore()
const user = useUserStore()
const callStore = useCallStore()

const filtro = ref('')
const soloDisponibles = ref(false)
const avisoEnviadoA = ref(null)
let timerAviso = null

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

function etiquetaZona(zoneId) {
  if (!zoneId) return 'Pasillo'
  return NOMBRES_ZONA[zoneId] || zoneId
}

function resolverEstado(p) {
  const enLlamada =
    callStore.activePeers?.includes?.(p.id) ||
    Boolean(callStore.remoteStreams?.[p.id]) ||
    Boolean(p.enLlamada) ||
    Boolean(p.inCall)

  if (enLlamada) {
    return { clave: 'llamada', texto: 'En llamada', clase: 'estado-ocupado' }
  }
  if (p.estado === 'ocupado' || p.status === 'busy' || p.reparando) {
    return { clave: 'ocupado', texto: 'Reparando', clase: 'estado-ocupado' }
  }
  if (p.estado === 'ausente' || p.status === 'away') {
    return { clave: 'ausente', texto: 'Ausente', clase: 'estado-ausente' }
  }
  return { clave: 'disponible', texto: 'Disponible', clase: 'estado-disponible' }
}

const tripulacion = computed(() => {
  const selfId = user.id || socket.id
  const propios = selfId
    ? [
        {
          id: selfId,
          nombre: user.nombre || user.name || user.username || 'Tú',
          zoneId: user.zoneId ?? null,
          color: user.color || '#34d399',
          esPropio: true,
          estado: { clave: 'disponible', texto: 'Tú', clase: 'estado-propio' },
        },
      ]
    : []

  const companeros = players.list
    .filter((p) => p.id !== selfId)
    .map((p) => ({
      id: p.id,
      nombre: p.nombre || p.name || p.username || `Tripulante ${String(p.id).slice(0, 4)}`,
      zoneId: p.zoneId ?? null,
      color: p.color || '#94a3b8',
      esPropio: false,
      estado: resolverEstado(p),
    }))

  return [...propios, ...companeros]
})

const tripulacionFiltrada = computed(() => {
  const q = filtro.value.trim().toLowerCase()

  return tripulacion.value.filter((m) => {
    if (soloDisponibles.value && !m.esPropio && m.estado.clave !== 'disponible') {
      return false
    }
    if (!q) return true
    const sala = etiquetaZona(m.zoneId).toLowerCase()
    return m.nombre.toLowerCase().includes(q) || sala.includes(q)
  })
})

const totalDisponibles = computed(() => {
  const selfId = user.id || socket.id
  return players.list.filter(
    (p) => p.id !== selfId && resolverEstado(p).clave === 'disponible'
  ).length
})

function alUnirseJugador(payload) {
  const jugador = payload?.player
  const selfId = user.id || socket.id
  if (jugador?.id && jugador.id !== selfId) {
    players.add(jugador)
  }
}

function alSalirJugador(payload) {
  if (payload?.id) {
    players.remove(payload.id)
  }
}

function alEntrarOtro({ zoneId, id }) {
  const selfId = user.id || socket.id
  if (id && id !== selfId) {
    players.setZone(id, zoneId)
  }
}

function alSalirOtro({ id }) {
  const selfId = user.id || socket.id
  if (id && id !== selfId) {
    players.setZone(id, null)
  }
}

function pedirAyuda(miembro) {
  socket.emit('crew:help-request', {
    to: miembro.id,
    zoneId: user.zoneId ?? null,
  })

  avisoEnviadoA.value = miembro.id
  clearTimeout(timerAviso)
  timerAviso = setTimeout(() => {
    avisoEnviadoA.value = null
  }, 2500)
}

onMounted(() => {
  socket.on('room:player-joined', alUnirseJugador)
  socket.on('room:player-left', alSalirJugador)
  socket.on('zone:member-joined', alEntrarOtro)
  socket.on('zone:member-left', alSalirOtro)
})

onUnmounted(() => {
  clearTimeout(timerAviso)
  socket.off('room:player-joined', alUnirseJugador)
  socket.off('room:player-left', alSalirJugador)
  socket.off('zone:member-joined', alEntrarOtro)
  socket.off('zone:member-left', alSalirOtro)
})
</script>

<template>
  <section class="panel-tripulacion" aria-label="Panel de tripulación">
    <div class="panel-cabecera">
      <div class="cabecera-titulo">
        <svg class="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
        <h3>Tripulación ({{ tripulacion.length }})</h3>
      </div>
      <span class="contador-libres">{{ totalDisponibles }} disp.</span>
    </div>

    <div class="panel-controles">
      <div class="campo-busqueda">
        <svg class="icono-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          v-model="filtro"
          type="text"
          placeholder="Buscar por nombre o sala…"
        />
      </div>

      <label class="filtro-disponibles">
        <input v-model="soloDisponibles" type="checkbox" />
        <span>Solo disponibles</span>
      </label>
    </div>

    <p v-if="tripulacionFiltrada.length === 0" class="vacio">
      No hay tripulantes que coincidan.
    </p>

    <ul v-else class="lista-tripulantes">
      <li
        v-for="m in tripulacionFiltrada"
        :key="m.id"
        class="item-tripulante"
        :class="{ 'es-propio': m.esPropio }"
      >
        <div class="avatar" :style="{ borderColor: m.color }">
          <span>{{ m.nombre.charAt(0).toUpperCase() }}</span>
          <span class="punto-estado" :class="m.estado.clase"></span>
        </div>

        <div class="datos">
          <div class="fila-superior">
            <strong class="nombre">{{ m.nombre }}</strong>
            <span class="etiqueta-estado" :class="m.estado.clase">
              {{ m.estado.texto }}
            </span>
          </div>

          <div class="ubicacion" :class="{ 'en-sala': m.zoneId }">
            <svg class="icono-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            <span>{{ etiquetaZona(m.zoneId) }}</span>
          </div>
        </div>

        <button
          v-if="!m.esPropio"
          type="button"
          class="btn-ayuda"
          :class="{ enviado: avisoEnviadoA === m.id }"
          :disabled="m.estado.clave === 'ausente'"
          :title="avisoEnviadoA === m.id ? 'Aviso enviado' : 'Pedir ayuda'"
          @click="pedirAyuda(m)"
        >
          <svg
            v-if="avisoEnviadoA === m.id"
            class="icono-sm"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
          <svg
            v-else
            class="icono-sm"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9" />
            <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5" />
            <circle cx="12" cy="12" r="2" />
            <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5" />
            <path d="M19.1 4.9C23 8.8 23 15.1 19.1 19" />
          </svg>
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.panel-tripulacion {
  background: #1e293b;
  color: #f8fafc;
  border: 2px solid #334155;
  border-radius: 10px;
  padding: 14px 16px;
  font-family: sans-serif;
}

.panel-cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 10px;
  border-bottom: 1px solid #334155;
  margin-bottom: 10px;
}

.cabecera-titulo {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.cabecera-titulo h3 {
  margin: 0;
  font-size: 0.98rem;
  font-weight: 700;
  color: #f8fafc;
  white-space: nowrap;
}

.contador-libres {
  font-size: 0.78rem;
  font-weight: 600;
  color: #34d399;
  background: rgba(16, 185, 129, 0.14);
  border: 1px solid rgba(52, 211, 153, 0.35);
  border-radius: 999px;
  padding: 2px 8px;
  white-space: nowrap;
  flex-shrink: 0;
}

.panel-controles {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 10px;
}

.campo-busqueda {
  display: flex;
  align-items: center;
  gap: 6px;
  background: #0f172a;
  border: 1px solid #334155;
  border-radius: 6px;
  padding: 6px 10px;
  color: #94a3b8;
}

.campo-busqueda:focus-within {
  border-color: #10b981;
}

.campo-busqueda input {
  width: 100%;
  background: transparent;
  border: none;
  outline: none;
  color: #f8fafc;
  font-size: 0.85rem;
}

.filtro-disponibles {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.8rem;
  color: #cbd5e1;
  cursor: pointer;
}

.lista-tripulantes {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 280px;
  overflow-y: auto;
}

.item-tripulante {
  display: flex;
  align-items: center;
  gap: 10px;
  background: #0f172a;
  border: 1px solid #334155;
  border-radius: 8px;
  padding: 8px 10px;
}

.item-tripulante.es-propio {
  border-color: #10b981;
}

.avatar {
  position: relative;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 2px solid #94a3b8;
  background: #1e293b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 0.85rem;
  flex-shrink: 0;
}

.punto-estado {
  position: absolute;
  bottom: -2px;
  right: -2px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  border: 2px solid #0f172a;
}

.punto-estado.estado-disponible,
.punto-estado.estado-propio {
  background: #10b981;
}

.punto-estado.estado-ocupado {
  background: #f59e0b;
}

.punto-estado.estado-ausente {
  background: #64748b;
}

.datos {
  flex: 1;
  min-width: 0;
}

.fila-superior {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}

.nombre {
  font-size: 0.88rem;
  font-weight: 600;
  color: #f8fafc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.etiqueta-estado {
  font-size: 0.72rem;
  font-weight: 600;
  flex-shrink: 0;
}

.etiqueta-estado.estado-disponible,
.etiqueta-estado.estado-propio {
  color: #34d399;
}

.etiqueta-estado.estado-ocupado {
  color: #fbbf24;
}

.etiqueta-estado.estado-ausente {
  color: #94a3b8;
}

.ubicacion {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 2px;
  font-size: 0.78rem;
  color: #94a3b8;
}

.ubicacion.en-sala {
  color: #cbd5e1;
}

.btn-ayuda {
  background: #1e293b;
  border: 1px solid #334155;
  color: #cbd5e1;
  border-radius: 6px;
  padding: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.btn-ayuda:hover:not(:disabled) {
  border-color: #10b981;
  color: #34d399;
}

.btn-ayuda:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.btn-ayuda.enviado {
  border-color: #10b981;
  background: rgba(16, 185, 129, 0.16);
  color: #34d399;
}

.vacio {
  margin: 8px 0 2px;
  font-size: 0.82rem;
  color: #94a3b8;
  text-align: center;
}

.icono {
  width: 16px;
  height: 16px;
  color: #34d399;
  flex-shrink: 0;
}

.icono-sm {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}

.icono-xs {
  width: 12px;
  height: 12px;
  flex-shrink: 0;
}
</style>