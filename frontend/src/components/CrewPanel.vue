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
}

function etiquetaZona(zoneId) {
  if (!zoneId) return 'Pasillo'
  return NOMBRES_ZONA[zoneId] || zoneId
}

function resolverEstado(p) {
  const enLlamada = callStore.activePeers?.includes?.(p.id) || Boolean(callStore.remoteStreams?.[p.id]) || Boolean(p.enLlamada) || Boolean(p.inCall)
  if (enLlamada) return { clave: 'llamada', texto: 'En llamada', clase: 'estado-ocupado' }
  if (p.estado === 'ocupado' || p.status === 'busy' || p.reparando) return { clave: 'ocupado', texto: 'Reparando', clase: 'estado-ocupado' }
  if (p.estado === 'ausente' || p.status === 'away') return { clave: 'ausente', texto: 'Ausente', clase: 'estado-ausente' }
  return { clave: 'disponible', texto: 'Disponible', clase: 'estado-disponible' }
}

const tripulacion = computed(() => {
  const selfId = user.id || socket.id
  const propios = selfId ? [{
    id: selfId, nombre: user.nombre || user.name || user.username || 'Tú', zoneId: user.zoneId ?? null,
    color: user.color || '#34d399', esPropio: true, estado: { clave: 'disponible', texto: 'Tú', clase: 'estado-propio' },
  }] : []

  // Asegura la compatibilidad tanto si players.list es un Array como un Set/Map
  const listaJugadores = Array.isArray(players.list) ? players.list : Array.from(players.list?.values() || [])
  const companeros = listaJugadores.filter((p) => p.id !== selfId).map((p) => ({
    id: p.id, nombre: p.nombre || p.name || p.username || `Tripulante ${String(p.id).slice(0, 4)}`,
    zoneId: p.zoneId ?? null, color: p.color || '#94a3b8', esPropio: false, estado: resolverEstado(p),
  }))

  return [...propios, ...companeros]
})

const tripulacionFiltrada = computed(() => {
  const q = filtro.value.trim().toLowerCase()
  return tripulacion.value.filter((m) => {
    if (soloDisponibles.value && !m.esPropio && m.estado.clave !== 'disponible') return false
    if (!q) return true
    return m.nombre.toLowerCase().includes(q) || etiquetaZona(m.zoneId).toLowerCase().includes(q)
  })
})

const totalDisponibles = computed(() => tripulacion.value.filter(p => !p.esPropio && p.estado.clave === 'disponible').length)

function pedirAyuda(miembroId) {
  socket.emit('crew:help-request', { to: miembroId, zoneId: user.zoneId ?? null })
  avisoEnviadoA.value = miembroId
  clearTimeout(timerAviso)
  timerAviso = setTimeout(() => { avisoEnviadoA.value = null }, 2000)
}

function alUnirseJugador(payload) { if (payload?.player?.id && payload.player.id !== (user.id || socket.id)) players.add(payload.player) }
function alSalirJugador(payload) { if (payload?.id) players.remove(payload.id) }
function alCambiarZonaOtro({ id, zoneId }) { if (id && id !== (user.id || socket.id)) players.setZone(id, zoneId) }

onMounted(() => {
  socket.on('room:player-joined', alUnirseJugador)
  socket.on('room:player-left', alSalirJugador)
  socket.on('room:player-zone', alCambiarZonaOtro)
})
onUnmounted(() => {
  clearTimeout(timerAviso)
  socket.off('room:player-joined', alUnirseJugador)
  socket.off('room:player-left', alSalirJugador)
  socket.off('room:player-zone', alCambiarZonaOtro)
})
</script>

<template>
  <section class="panel tripulacion" aria-labelledby="titulo-tripulacion">
    <div class="panel-cabecera">
      <h2 id="titulo-tripulacion" class="panel-titulo">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
        Tripulación ({{ tripulacion.length }})
      </h2>
      <span class="insignia insignia-cian">{{ totalDisponibles }} disponible{{ totalDisponibles === 1 ? '' : 's' }}</span>
    </div>

    <div class="controles">
      <label class="busqueda">
        <span class="solo-lector">Buscar tripulante por nombre o sala</span>
        <svg class="icono-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input v-model="filtro" type="search" placeholder="Buscar por nombre o sala…" />
      </label>

      <label class="filtro">
        <input v-model="soloDisponibles" type="checkbox" />
        <span>Solo disponibles</span>
      </label>
    </div>

    <p v-if="tripulacionFiltrada.length === 0" class="vacio">No hay tripulantes que coincidan.</p>

    <ul v-else class="lista">
      <li
        v-for="m in tripulacionFiltrada"
        :key="m.id"
        class="tripulante"
        :class="{ 'es-propio': m.esPropio }"
      >
        <div class="avatar" :style="{ '--color-jugador': m.color }" aria-hidden="true">
          <span>{{ m.nombre.charAt(0).toUpperCase() }}</span>
          <span class="punto" :class="m.estado.clase"></span>
        </div>

        <div class="datos">
          <div class="fila">
            <strong class="nombre">{{ m.nombre }}</strong>
            <span class="estado" :class="m.estado.clase">{{ m.estado.texto }}</span>
          </div>
          <div class="ubicacion" :class="{ 'en-sala': m.zoneId }">
            <svg class="icono-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            <span>{{ etiquetaZona(m.zoneId) }}</span>
          </div>
        </div>

        <!-- Botón de ayuda funcional fusionado con el estilo del dev -->
        <button
          v-if="!m.esPropio"
          type="button"
          class="btn btn-icono btn-ayuda"
          :class="{ enviado: avisoEnviadoA === m.id }"
          :disabled="m.estado.clave === 'ausente'"
          :aria-label="avisoEnviadoA === m.id ? `Aviso enviado a ${m.nombre}` : `Pedir ayuda a ${m.nombre}`"
          :title="avisoEnviadoA === m.id ? 'Aviso enviado' : 'Pedir ayuda'"
          @click="pedirAyuda(m.id)"
        >
          <span v-if="avisoEnviadoA === m.id" class="txt-btn-ayuda">Enviado</span>
          <svg
            v-else
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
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
.tripulacion {
  flex-shrink: 0;
}

.controles {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  margin-bottom: var(--sp-3);
}

.busqueda {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  min-height: 40px;
  padding: 0 var(--sp-3);
  background: var(--c-fondo-hundido);
  border: 1px solid var(--c-borde-control);
  border-radius: var(--radio-1);
  color: var(--c-texto-3);
}

.busqueda:focus-within {
  border-color: var(--c-cian);
  outline: 2px solid var(--c-cian);
  outline-offset: 1px;
}

.busqueda input {
  flex: 1;
  min-width: 0;
  padding: var(--sp-2) 0;
  background: transparent;
  border: none;
  outline: none;
  color: var(--c-texto);
  font-size: var(--texto-sm);
}

.busqueda input::placeholder {
  color: var(--c-texto-3);
}

.filtro {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  min-height: 32px;
  font-size: var(--texto-sm);
  color: var(--c-texto-2);
  cursor: pointer;
}

.filtro input {
  width: 16px;
  height: 16px;
  accent-color: var(--c-cian);
}

.lista {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  max-height: 240px;
  overflow-y: auto;
  padding: 0;
  margin: 0;
  list-style: none;
}

.tripulante {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-2) var(--sp-3);
  background: var(--c-fondo-hundido);
  border: 1px solid var(--c-borde);
  border-radius: var(--radio-1);
}

.tripulante.es-propio {
  border-color: var(--c-cian);
}

.avatar {
  position: relative;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  border: 3px solid var(--color-jugador);
  border-radius: 50%;
  background: var(--c-superficie);
  font-size: var(--texto-sm);
  font-weight: 700;
}

.punto {
  position: absolute;
  right: -4px;
  bottom: -4px;
  width: 11px;
  height: 11px;
  border: 2px solid var(--c-fondo-hundido);
  border-radius: 2px;
  background: var(--c-texto-3);
}

.punto.estado-disponible,
.punto.estado-propio {
  background: var(--c-cian);
}

.punto.estado-ocupado {
  background: var(--c-ambar);
}

.datos {
  flex: 1;
  min-width: 0;
}

.fila {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-2);
}

.nombre {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--texto-sm);
}

.estado {
  flex-shrink: 0;
  font-size: var(--texto-xs);
  font-weight: 700;
  color: var(--c-texto-3);
}

.estado.estado-disponible,
.estado.estado-propio {
  color: var(--c-cian);
}

.estado.estado-ocupado {
  color: var(--c-ambar);
}

.ubicacion {
  display: flex;
  align-items: center;
  gap: var(--sp-1);
  font-size: var(--texto-xs);
  color: var(--c-texto-3);
}

.ubicacion.en-sala {
  color: var(--c-texto-2);
}

/* Estilos de botón base fusionados */
.btn-ayuda {
  background: var(--c-fondo-hundido);
  border: 1px solid var(--c-borde);
  color: var(--c-texto-2);
  border-radius: 6px;
  padding: 6px 10px;
  cursor: pointer;
  display: grid;
  place-items: center;
}

.btn-ayuda:hover:not(:disabled) {
  border-color: var(--c-cian);
  color: var(--c-cian);
}

.btn-ayuda:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.btn-ayuda.enviado {
  border-color: var(--c-cian);
  background: var(--c-cian-suave, rgba(16, 185, 129, 0.16));
  color: var(--c-cian);
}

.txt-btn-ayuda {
  font-size: 0.7rem;
  font-weight: bold;
}

.btn-ayuda svg {
  width: 14px;
  height: 14px;
}

.vacio {
  font-size: var(--texto-sm);
  color: var(--c-texto-3);
  text-align: center;
}

.solo-lector {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border-width: 0;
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