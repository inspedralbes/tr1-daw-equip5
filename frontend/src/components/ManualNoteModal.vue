<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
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

socket.on('server:manualUpdate', (nuevoLog) => { logManual.value = nuevoLog })
socket.on('client:forceOpenManual', () => { modalAbierto.value = true })
socket.on('server:helpRequested', (datos) => {
  avisoAyuda.value = datos; clearTimeout(timerAyuda)
  timerAyuda = setTimeout(() => { avisoAyuda.value = null }, 6000)
})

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

onMounted(() => window.addEventListener('keydown', alPulsarTeclaNota))
onUnmounted(() => { window.removeEventListener('keydown', alPulsarTeclaNota); clearTimeout(timerAyuda) })
</script>

<template>
  <Transition name="pop">
    <div v-if="avisoAyuda" class="banner-ayuda" role="alert">
      <strong>{{ avisoAyuda.fromName }}</strong> necesita ayuda en <strong>{{ avisoAyuda.zoneId }}</strong>
      <button class="btn-cerrar" @click="avisoAyuda = null">Cerrar</button>
    </div>
  </Transition>

  <Transition name="pop">
    <div v-if="soyOperador && swapRequest" class="banner-relevo" role="alert">
      <div class="relevo-info">
        <div class="relevo-header">
          <svg class="icono-alerta" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/>
            <line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
          <strong>Petición de Relevo</strong>
        </div>
        <span>{{ swapRequest.fromName }} solicita el control.</span>
      </div>
      <div class="relevo-acciones">
        <button class="btn-rechazar" @click="responderRelevo(false)">Rechazar</button>
        <button class="btn-aceptar" @click="responderRelevo(true)">Ceder Puesto</button>
      </div>
    </div>
  </Transition>

  <Transition name="fade" mode="out-in">
    <button v-if="esComunicaciones && !modalAbierto && !operadorOcupado" class="prompt-interaccion" @click="intentarAbrirConsola">
      <span class="tecla-f">F</span> Asumir Control de Consola Central
    </button>
    
    <button v-else-if="esComunicaciones && !modalAbierto && operadorOcupado && !swapRequest" class="prompt-interaccion prompt-relevo" @click="pedirRelevo">
      <span class="tecla-f">F</span> Solicitar Relevo
    </button>
    
    <div v-else-if="esComunicaciones && !modalAbierto && operadorOcupado && swapRequest && swapRequest.fromId === (user.id || socket.id)" class="prompt-interaccion prompt-esperando">
      <svg class="icono-loader spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
      </svg>
      Esperando respuesta...
    </div>
  </Transition>

  <p v-if="errorConsola && esComunicaciones && !modalAbierto" class="txt-error-consola">{{ errorConsola }}</p>

  <Transition name="crt-fade">
    <div v-if="modalAbierto" class="terminal-overlay">
      <div class="estado-megafonia" :class="{ 'muteado': tripulantesEnSala > 0 }">
        <template v-if="tripulantesEnSala === 0">
          <svg class="icono-megafonia" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/>
          </svg>
          MEGAFONÍA GLOBAL ACTIVA (TRANSMISIÓN CIEGA)
        </template>
        <template v-else>
          <svg class="icono-megafonia" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
            <line x1="23" y1="9" x2="17" y2="15"/>
            <line x1="17" y1="9" x2="23" y2="15"/>
          </svg>
          MEGAFONÍA SILENCIADA (NEGOCIANDO RELEVO)
        </template>
      </div>

      <div class="terminal-crt">
        <div class="scanlines"></div>
        <header class="term-header">
          <span>SYS_COM // NAVE PRINCIPAL // MODO OPERADOR</span>
          <button class="btn-esc" @click="modalAbierto = false">[ ESC PARA SALIR ]</button>
        </header>

        <div class="term-body">
          <p class="boot-text">Conexión establecida. Recibiendo telemetría de la nave...</p>
          <hr class="term-divider" />
          
          <div class="log-list">
            <div v-for="log in logManual" :key="log.id" class="log-item" :class="{ resuelto: log.resolved }">
              <span class="log-status">{{ log.resolved ? '[ OK ]' : '[ ALERTA ]' }}</span>
              <div class="log-content">
                <strong>{{ log.sala }} - {{ log.titulo }}</strong>
                <p class="log-instruccion">{{ log.instrucciones }}</p>
              </div>
            </div>
            <p v-if="logManual.length === 0" class="blink-cursor">> Escaneando integridad del casco_</p>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.banner-relevo { 
  position: fixed; 
  top: 80px; 
  left: 50%; 
  transform: translateX(-50%); 
  display: flex; 
  align-items: center; 
  gap: 20px; 
  background: #1e293b; 
  border: 2px solid #f59e0b; 
  color: #f8fafc; 
  border-radius: 12px; 
  padding: 12px 20px; 
  box-shadow: 0 10px 30px rgba(0,0,0,0.6); 
  z-index: 2500; 
}
.relevo-info { display: flex; flex-direction: column; gap: 4px; } 
.relevo-header { display: flex; align-items: center; gap: 6px; }
.icono-alerta { width: 18px; height: 18px; color: #fbbf24; }
.relevo-info strong { color: #fbbf24; font-size: 1.1rem; line-height: 1; } 
.relevo-info span { font-size: 0.85rem; color: #cbd5e1; }
.relevo-acciones { display: flex; gap: 10px; } 
.btn-rechazar { background: rgba(239, 68, 68, 0.2); border: 1px solid #ef4444; color: #fca5a5; padding: 6px 12px; border-radius: 6px; cursor: pointer; transition: 0.2s; } 
.btn-rechazar:hover { background: #ef4444; color: #fff; }
.btn-aceptar { background: #059669; border: 1px solid #10b981; color: white; padding: 6px 12px; border-radius: 6px; font-weight: bold; cursor: pointer; transition: 0.2s; }
.btn-aceptar:hover { background: #10b981; }

.banner-ayuda { position: fixed; top: 20px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 10px; background: #0f172a; border: 2px solid #10b981; color: #f8fafc; border-radius: 999px; padding: 10px 18px; font-family: sans-serif; font-size: 0.88rem; box-shadow: 0 8px 24px rgba(0,0,0,0.5); z-index: 1050; }
.btn-cerrar { background: transparent; border: 1px solid #334155; color: #94a3b8; border-radius: 999px; padding: 2px 8px; font-size: 0.75rem; cursor: pointer; }

.prompt-interaccion { position: fixed; bottom: 60px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 12px; background: rgba(15, 23, 42, 0.9); color: #f8fafc; border: 2px solid #38bdf8; border-radius: 999px; padding: 8px 24px 8px 8px; font-family: sans-serif; font-size: 1rem; font-weight: 700; cursor: pointer; box-shadow: 0 10px 25px rgba(0,0,0,0.5); z-index: 500; }
.prompt-interaccion:hover { background: #0f172a; transform: translateX(-50%) scale(1.05); }
.tecla-f { background: #38bdf8; color: #082f49; border-radius: 50%; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; font-weight: 900; }
.prompt-relevo { border-color: #f59e0b; } 
.prompt-esperando { border-color: #64748b; background: #0f172a; cursor: default; }

.icono-loader { width: 18px; height: 18px; margin-left: 10px; color: #94a3b8; }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { 100% { transform: rotate(360deg); } }

.txt-error-consola { position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); color: #f87171; font-family: monospace; z-index: 500; text-shadow: 0 0 5px #f87171; }

.terminal-overlay { 
  position: fixed; 
  inset: 0; 
  background: rgba(0, 5, 0, 0.95); 
  display: flex; 
  align-items: center; 
  justify-content: center; 
  z-index: 2000; 
  padding: 40px 20px;
} 

.terminal-crt { 
  position: relative; 
  width: 100%; 
  max-width: 900px; 
  height: 85vh; 
  border: 2px solid #4ade80; 
  border-radius: 12px; 
  background: #021a08; 
  box-shadow: 0 0 25px rgba(74, 222, 128, 0.4), inset 0 0 40px rgba(0, 0, 0, 0.8); 
  overflow: hidden; 
  display: flex; 
  flex-direction: column; 
  color: #4ade80; 
  font-family: 'Courier New', Courier, monospace; 
  text-shadow: 0 0 4px #4ade80; 
  padding-top: 45px;
} 

.estado-megafonia { 
  position: absolute; 
  top: 15px; 
  left: 50%; 
  transform: translateX(-50%); 
  display: flex; 
  align-items: center; 
  gap: 8px; 
  background: rgba(16, 185, 129, 0.2); 
  border: 1px solid #10b981; 
  color: #34d399; 
  padding: 4px 16px; 
  border-radius: 999px; 
  font-family: monospace; 
  font-weight: bold; 
  font-size: 0.85rem; 
  letter-spacing: 1px; 
  z-index: 2001; 
  text-shadow: 0 0 5px #10b981; 
} 
.estado-megafonia.muteado { background: rgba(239, 68, 68, 0.2); border-color: #ef4444; color: #fca5a5; text-shadow: 0 0 5px #ef4444; }
.icono-megafonia { width: 18px; height: 18px; }

.scanlines { position: absolute; inset: 0; background: repeating-linear-gradient(0deg, rgba(0,0,0,0.15), rgba(0,0,0,0.15) 1px, transparent 1px, transparent 2px); pointer-events: none; z-index: 10; opacity: 0.6; } 

.term-header { 
  display: flex; 
  justify-content: space-between; 
  padding: 16px 24px;
  border-bottom: 2px solid #4ade80; 
  background: rgba(74, 222, 128, 0.1); 
  font-size: 1.1rem;
} 
.btn-esc { background: transparent; border: none; color: #4ade80; font-family: inherit; font-size: 1rem; cursor: pointer; text-shadow: inherit; } 
.btn-esc:hover { background: #4ade80; color: #021a08; } 

.term-body { 
  flex: 1; 
  padding: 24px;
  overflow-y: auto; 
  z-index: 2; 
} 
.boot-text { margin: 0 0 5px; opacity: 0.8; } 
.term-divider { border: none; border-top: 1px dashed #4ade80; margin: 15px 0; opacity: 0.5; }

.log-list { display: flex; flex-direction: column; gap: 15px; } 

.log-item { 
  display: flex; 
  flex-direction: column;
  gap: 8px; 
  padding: 16px; 
  background: rgba(74, 222, 128, 0.05); 
  border-left: 4px solid #4ade80; 
  transition: opacity 0.3s; 
} 
.log-item.resuelto { opacity: 0.4; text-decoration: line-through; border-left-color: #64748b; color: #64748b; text-shadow: none; } 

.log-status { 
  font-weight: bold; 
  font-size: 1.1rem;
} 

.log-content strong { 
  display: block; 
  margin-bottom: 6px; 
  font-size: 1.2rem;
} 

.log-instruccion { margin: 0; color: #a7f3d0; } 
.log-item.resuelto .log-instruccion { color: inherit; } 
.blink-cursor { animation: blink 1s step-end infinite; }
@keyframes blink { 50% { opacity: 0; } } 
.fade-enter-active, .fade-leave-active { transition: opacity 0.2s, transform 0.2s; } 
.fade-enter-from, .fade-leave-to { opacity: 0; transform: translate(-50%, 20px); } 
.pop-enter-active, .pop-leave-active { transition: opacity 0.3s, transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275); } 
.pop-enter-from, .pop-leave-to { opacity: 0; transform: translate(-50%, -20px) scale(0.9); } 
.crt-fade-enter-active, .crt-fade-leave-active { transition: opacity 0.3s, transform 0.3s; } 
.crt-fade-enter-from, .crt-fade-leave-to { opacity: 0; transform: scale(0.98); }
</style>