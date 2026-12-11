<script setup>
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { socket } from '@/services/socket'
import { useUserStore } from '@/stores/user'
import { usePlayersStore } from '@/stores/players'

const props = defineProps({ shipState: Object })
const user = useUserStore()
const playersStore = usePlayersStore()

const modalAbierto = ref(false)
const logManual = ref([])
const avisoAyuda = ref(null)
const errorConsola = ref('')
let timerAyuda = null

const esComunicaciones = computed(() => user.zoneId === 'comunicaciones')
const idOperador = computed(() => props.shipState?.operador)
const soyOperador = computed(() => idOperador.value && (idOperador.value === user.id || idOperador.value === socket.id))
const operadorOcupado = computed(() => idOperador.value && !soyOperador.value)
const swapRequest = computed(() => props.shipState?.swapRequest)

const tripulantesEnSala = computed(() => {
  try {
    const lista = playersStore?.players
    if (!lista) return 0
    
    // Si es un Array normal
    if (Array.isArray(lista)) {
      return lista.filter(p => p && p.zoneId === 'comunicaciones' && p.id !== user.id).length
    }
    // Si es un Map (común en Vue/Pinia para guardar usuarios por ID)
    if (lista instanceof Map) {
      return Array.from(lista.values()).filter(p => p && p.zoneId === 'comunicaciones' && p.id !== user.id).length
    }
    // Si es un Objeto
    return Object.values(lista).filter(p => p && p.zoneId === 'comunicaciones' && p.id !== user.id).length
  } catch (e) {
    return 0
  }
})

function intentarAbrirConsola() {
  if (operadorOcupado.value) return 
  
  socket.emit('client:readManual', {}, (res) => {
    if (res?.ok) { 
      logManual.value = res.log || []; 
      modalAbierto.value = true; 
      errorConsola.value = ''; 
    } else { 
      errorConsola.value = res?.message || 'Error de conexión con la consola.'; 
    }
  })
}

function pedirRelevo() { 
  socket.emit('operator:request-swap', {}, (res) => {
    if (res && !res.ok) errorConsola.value = 'No se pudo pedir el relevo.';
  }) 
}

function responderRelevo(accept) {
  socket.emit('operator:answer-swap', { accept })
  if (accept) modalAbierto.value = false 
}

function handleManualUpdate(nuevoLog) {
  logManual.value = nuevoLog
}

function handleForceOpenManual() {
  modalAbierto.value = true
}

function handleHelpRequested(datos) {
  avisoAyuda.value = datos
  clearTimeout(timerAyuda)

  timerAyuda = setTimeout(() => {
    avisoAyuda.value = null
  }, 6000)
}

function alPulsarTeclaNota(e) {
  if ((e.key === 'f' || e.key === 'F') && e.target.tagName !== 'INPUT') {
    if (esComunicaciones.value && !modalAbierto.value) {
      e.preventDefault() 
      if (operadorOcupado.value) pedirRelevo()
      else intentarAbrirConsola()
    }
  }
  
  if (e.key === 'Escape' && modalAbierto.value) {
    modalAbierto.value = false
  }
}

watch(modalAbierto, (nuevoValor) => {
  if (!nuevoValor && soyOperador.value) {
    socket.emit('operator:release')
  }
})

// Foco: al abrir la consola el foco entra en ella; al cerrarla vuelve a donde estaba
const terminal = ref(null)
let focoAnterior = null
watch(modalAbierto, async (abierto) => {
  if (abierto) {
    focoAnterior = document.activeElement
    await nextTick()
    terminal.value?.focus()
  } else if (focoAnterior instanceof HTMLElement && document.contains(focoAnterior)) {
    focoAnterior.focus()
  }
})

watch(() => user.zoneId, (newZone) => {
  if (newZone !== 'comunicaciones' && modalAbierto.value) {
    modalAbierto.value = false
  }
})

watch(soyOperador, (ahoraSoyOp) => {
  if (!ahoraSoyOp && modalAbierto.value) {
    modalAbierto.value = false
  }
})

onMounted(() => {
  window.addEventListener('keydown', alPulsarTeclaNota)

  socket.on('server:manualUpdate', handleManualUpdate)
  socket.on('client:forceOpenManual', handleForceOpenManual)
  socket.on('server:helpRequested', handleHelpRequested)
})

onUnmounted(() => {
  window.removeEventListener('keydown', alPulsarTeclaNota)

  socket.off('server:manualUpdate', handleManualUpdate)
  socket.off('client:forceOpenManual', handleForceOpenManual)
  socket.off('server:helpRequested', handleHelpRequested)

  clearTimeout(timerAyuda)
})
</script>

<template>
  <!-- Avisos e interacciones: van a la barra inferior de la nave, sin tapar el mapa -->
  <Teleport defer to="#interacciones-nave">
    <Transition name="aparecer">
      <div v-if="avisoAyuda" class="aviso aviso-ayuda" role="alert">
        <svg class="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9" />
          <path d="M19.1 4.9C23 8.8 23 15.1 19.1 19" />
          <circle cx="12" cy="12" r="2" />
        </svg>
        <span><strong>{{ avisoAyuda.fromName }}</strong> necesita ayuda en <strong>{{ avisoAyuda.zoneId }}</strong></span>
        <button type="button" class="btn btn-compacto" @click="avisoAyuda = null">Cerrar</button>
      </div>
    </Transition>

    <Transition name="aparecer">
      <div v-if="soyOperador && swapRequest" class="aviso aviso-relevo" role="alert">
        <svg class="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
        <span><strong>Petición de relevo:</strong> {{ swapRequest.fromName }} solicita el control.</span>
        <button type="button" class="btn btn-compacto" @click="responderRelevo(false)">Rechazar</button>
        <button type="button" class="btn btn-primario btn-compacto" @click="responderRelevo(true)">Ceder puesto</button>
      </div>
    </Transition>

    <Transition name="aparecer" mode="out-in">
      <button
        v-if="esComunicaciones && !modalAbierto && !operadorOcupado"
        type="button"
        class="btn btn-accion"
        @click="intentarAbrirConsola"
      >
        <kbd class="tecla-atajo">F</kbd> Asumir el control de la consola central
      </button>

      <button
        v-else-if="esComunicaciones && !modalAbierto && operadorOcupado && !swapRequest"
        type="button"
        class="btn btn-accion btn-accion-ambar"
        @click="pedirRelevo"
      >
        <kbd class="tecla-atajo">F</kbd> Solicitar relevo al operador
      </button>

      <div
        v-else-if="
          esComunicaciones &&
          !modalAbierto &&
          operadorOcupado &&
          swapRequest &&
          swapRequest.fromId === (user.id || socket.id)
        "
        class="aviso"
        role="status"
      >
        <svg class="icono girar" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M21 12a9 9 0 1 1-6.219-8.56" />
        </svg>
        Esperando respuesta del operador…
      </div>
    </Transition>

    <p v-if="errorConsola && esComunicaciones && !modalAbierto" class="mensaje-error" role="alert">
      {{ errorConsola }}
    </p>
  </Teleport>

  <!-- Consola central: manual de averías -->
  <Transition name="abrir">
    <div v-if="modalAbierto" class="velo velo-terminal">
      <section
        ref="terminal"
        class="terminal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="consola-titulo"
        tabindex="-1"
      >
        <header class="terminal-cabecera">
          <div>
            <p class="etiqueta-consola">SYS_COM · Nave principal · Modo operador</p>
            <h2 id="consola-titulo">Consola central · Manual de averías</h2>
          </div>
          <button type="button" class="btn" @click="modalAbierto = false">
            <kbd class="tecla-atajo">Esc</kbd> Salir
          </button>
        </header>

        <p class="megafonia" :class="{ silenciada: tripulantesEnSala > 0 }" role="status">
          <template v-if="tripulantesEnSala === 0">
            <svg class="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
            </svg>
            Megafonía global activa (transmisión ciega)
          </template>
          <template v-else>
            <svg class="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <line x1="23" y1="9" x2="17" y2="15" />
              <line x1="17" y1="9" x2="23" y2="15" />
            </svg>
            Megafonía silenciada (negociando relevo)
          </template>
        </p>

        <div class="terminal-cuerpo">
          <p class="arranque">&gt; Conexión establecida. Recibiendo telemetría de la nave…</p>

          <ol class="registro" aria-label="Registro de averías">
            <li v-for="log in logManual" :key="log.id" class="entrada" :class="{ resuelta: log.resolved }">
              <span class="entrada-estado" :class="log.resolved ? 'insignia insignia-neutra' : 'insignia insignia-rojo'">
                {{ log.resolved ? 'Resuelta' : 'Alerta' }}
              </span>
              <div class="entrada-detalle">
                <strong>{{ log.sala }} · {{ log.titulo }}</strong>
                <p class="instruccion">{{ log.instrucciones }}</p>
              </div>
            </li>
          </ol>
          <p v-if="logManual.length === 0" class="arranque">&gt; Escaneando integridad del casco…</p>
        </div>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.aviso {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--sp-2) var(--sp-3);
  min-height: 40px;
  padding: var(--sp-1) var(--sp-3);
  background: var(--c-fondo-hundido);
  border: 1px solid var(--c-borde-control);
  border-radius: var(--radio-1);
  font-size: var(--texto-sm);
}

.aviso-ayuda {
  border-color: var(--c-cian);
}

.aviso-ayuda .icono {
  color: var(--c-cian);
}

.aviso-relevo {
  border-color: var(--c-ambar);
}

.aviso-relevo .icono,
.aviso-relevo strong {
  color: var(--c-ambar);
}

.icono {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}

.btn-compacto {
  min-height: 32px;
  padding: var(--sp-1) var(--sp-3);
}

.btn-accion {
  border-color: var(--c-cian);
  background: var(--c-cian-suave);
}

.btn-accion-ambar {
  border-color: var(--c-ambar);
  background: var(--c-ambar-suave);
}

.btn-accion-ambar .tecla-atajo {
  border-color: var(--c-ambar);
  color: var(--c-ambar);
}

.girar {
  animation: girar 1s linear infinite;
}

@keyframes girar {
  to {
    transform: rotate(360deg);
  }
}

.aparecer-enter-active,
.aparecer-leave-active {
  transition:
    opacity var(--t-media),
    transform var(--t-media);
}

.aparecer-enter-from,
.aparecer-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

.velo-terminal {
  z-index: var(--capa-terminal);
}

.terminal {
  display: flex;
  flex-direction: column;
  width: min(900px, 100%);
  height: min(85dvh, 760px);
  background: var(--c-fondo-hundido);
  border: 1px solid var(--c-cian);
  border-radius: var(--radio-2);
  box-shadow: var(--sombra);
}

.terminal:focus,
.terminal:focus-visible {
  outline: none; /* el marco cian ya indica que la consola está activa */
}

.terminal-cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  padding: var(--sp-4) var(--sp-5);
  background: var(--c-superficie);
  border-bottom: var(--borde);
  border-radius: var(--radio-2) var(--radio-2) 0 0;
}

.terminal-cabecera h2 {
  font-size: var(--texto-lg);
}

.megafonia {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  margin: var(--sp-3) var(--sp-5) 0;
  padding: var(--sp-2) var(--sp-3);
  border: 1px solid var(--c-cian);
  border-radius: var(--radio-1);
  background: var(--c-cian-suave);
  color: var(--c-cian);
  font-size: var(--texto-sm);
  font-weight: 700;
}

.megafonia.silenciada {
  border-color: var(--c-ambar);
  background: var(--c-ambar-suave);
  color: var(--c-ambar);
}

.terminal-cuerpo {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: var(--sp-4) var(--sp-5) var(--sp-5);
  font-family: var(--fuente-mono);
}

.arranque {
  margin-bottom: var(--sp-3);
  color: var(--c-texto-3);
  font-size: var(--texto-sm);
}

.registro {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  padding: 0;
  list-style: none;
}

.entrada {
  display: flex;
  align-items: flex-start;
  gap: var(--sp-3);
  padding: var(--sp-3) var(--sp-4);
  background: var(--c-superficie);
  border: var(--borde);
  border-left: 4px solid var(--c-rojo);
  border-radius: var(--radio-1);
}

.entrada.resuelta {
  border-left-color: var(--c-borde);
  opacity: 0.6;
}

.entrada-estado {
  flex-shrink: 0;
  min-width: 72px;
  justify-content: center;
  font-family: var(--fuente);
}

.entrada-detalle {
  min-width: 0;
}

.entrada-detalle strong {
  display: block;
  margin-bottom: var(--sp-1);
  font-family: var(--fuente);
  font-size: var(--texto-md);
}

.resuelta .entrada-detalle strong {
  text-decoration: line-through;
}

/* La instrucción es lo que se lee en voz alta: grande y clara */
.instruccion {
  color: var(--c-cian);
  font-size: var(--texto-md);
  overflow-wrap: anywhere;
}

.resuelta .instruccion {
  color: var(--c-texto-3);
}

.abrir-enter-active,
.abrir-leave-active {
  transition: opacity var(--t-media);
}

.abrir-enter-from,
.abrir-leave-to {
  opacity: 0;
}

@media (max-width: 600px) {
  .terminal-cabecera {
    flex-direction: column;
    align-items: stretch;
  }

  .entrada {
    flex-direction: column;
  }
}
</style>