<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { bus } from '@/game/bus'

const props = defineProps({ 
  panel: { type: Object, required: true }, 
  errorMsg: { type: String, default: '' } 
})
const emit = defineEmits(['close', 'attempt'])

const COLOR_HEX = { rojo: '#ef4444', azul: '#3b82f6', amarillo: '#eab308', verde: '#10b981', naranja: '#f97316', blanco: '#f8fafc' }
const feedbackLocal = ref('')

const conexionesCables = ref({})
const cableSeleccionado = ref(null)
const secuenciaElegida = ref([])
const codigoPin = ref('')
const interruptoresEstado = ref({})
const slidersValores = ref({})
const dialesValores = ref([])
const patronValores = ref([])
const simbolosSeleccionados = ref([])

watch(() => props.errorMsg, (nuevo) => { 
  feedbackLocal.value = nuevo || '' 
})

watch(() => props.panel, (p) => {
  if (!p) return
  feedbackLocal.value = ''
  conexionesCables.value = {}
  cableSeleccionado.value = null
  secuenciaElegida.value = []
  codigoPin.value = ''
  interruptoresEstado.value = {}
  slidersValores.value = {}
  dialesValores.value = []
  patronValores.value = []
  simbolosSeleccionados.value = []
  
  if (p.mecanica === 'interruptores') {
    for (const n of p.config?.interruptores || []) interruptoresEstado.value[n] = false
  }
  if (p.mecanica === 'sliders') {
    for (const c of p.config?.controles || []) slidersValores.value[c.id] = c.min
  }
  if (p.mecanica === 'diales') {
    const qty = p.config?.diales?.length || 3
    for (let i = 0; i < qty; i++) dialesValores.value.push(0)
  }
}, { immediate: true })

function cerrar() { emit('close') }
function alPulsarTecla(e) { if (e.key === 'Escape') cerrar() }

onMounted(() => { 
  bus.emit('player:freeze', true)
  window.addEventListener('keydown', alPulsarTecla) 
})
onBeforeUnmount(() => { 
  bus.emit('player:freeze', false)
  window.removeEventListener('keydown', alPulsarTecla) 
})

// MÉTODOS DE REPARACIÓN
function seleccionarIzquierda(c) { 
  cableSeleccionado.value = cableSeleccionado.value === c ? null : c 
}
function conectarDerecha(d) { 
  if (!cableSeleccionado.value) return
  conexionesCables.value = { ...conexionesCables.value, [cableSeleccionado.value]: d }
  cableSeleccionado.value = null 
}
function enviarCables() { emit('attempt', { ...conexionesCables.value }) }

function pulsarBotonSecuencia(o) { if (!secuenciaElegida.value.includes(o)) secuenciaElegida.value.push(o) }
function reiniciarSecuencia() { secuenciaElegida.value = [] }
function enviarSecuencia() { emit('attempt', [...secuenciaElegida.value]) }

function agregarDigito(d) { if (codigoPin.value.length < (props.panel.config?.longitud || 4)) codigoPin.value += String(d) }
function borrarPin() { codigoPin.value = '' }
function enviarPin() { emit('attempt', codigoPin.value) }

function alternarInterruptor(n) { interruptoresEstado.value[n] = !interruptoresEstado.value[n] }
function enviarInterruptores() { emit('attempt', { ...interruptoresEstado.value }) }
function enviarSliders() { emit('attempt', { ...slidersValores.value }) }

function rotarDial(idx) { dialesValores.value[idx] = (dialesValores.value[idx] + 90) % 360 }
function enviarDiales() { emit('attempt', [...dialesValores.value]) }

function togglePatron(idx) { 
  const p = patronValores.value
  if (p.includes(idx)) patronValores.value = p.filter(i => i !== idx)
  else patronValores.value.push(idx) 
}
function enviarPatron() { emit('attempt', [...patronValores.value].sort()) }

function addSimbolo(sym) { if (simbolosSeleccionados.value.length < 3) simbolosSeleccionados.value.push(sym) }
function clearSimbolos() { simbolosSeleccionados.value = [] }
function enviarSimbolos() { emit('attempt', [...simbolosSeleccionados.value]) }
</script>

<template>
  <div class="fondo" @click.self="cerrar">
    <section class="modal-scifi" role="dialog" aria-modal="true">
      <header class="modal-cabecera">
        <div class="titulo-grupo">
          <svg class="icono-titulo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
          </svg>
          <div>
            <h2>HARDWARE // {{ panel.sala }}</h2>
            <p class="averia">{{ panel.titulo }}</p>
          </div>
        </div>
        <button class="btn-icono-cerrar" @click="cerrar">
          <svg class="icono-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" x2="6" y1="6" y2="18" />
            <line x1="6" x2="18" y1="6" y2="18" />
          </svg>
        </button>
      </header>

      <div class="cuerpo-mecanica">
        <p class="descripcion">{{ panel.descripcion }}</p>

        <!-- MECÁNICA DE CABLES (DISEÑO AMONG US) -->
        <div v-if="panel.mecanica === 'cables'" class="zona-cables">
          <div class="cables-tablero">
            <!-- Columna Izquierda -->
            <div class="col-izq">
              <button 
                v-for="(c, idx) in panel.config?.colores" :key="'izq-'+c" 
                class="cable-punto izq" 
                :class="{ 'activo': cableSeleccionado === c, 'conectado': conexionesCables[c] }" 
                @click="seleccionarIzquierda(c)"
              >
                <div class="cable-strip" :style="{ backgroundColor: COLOR_HEX[c] }"></div>
                <div class="cable-conector"></div>
              </button>
            </div>
            
            <!-- Columna Derecha (Desordenada visualmente para mayor desafío) -->
            <div class="col-der">
              <button 
                v-for="(c, idx) in panel.config?.colores" :key="'der-'+c" 
                class="cable-punto der" 
                :class="{ 'target-activo': cableSeleccionado }"
                :disabled="!cableSeleccionado" 
                @click="conectarDerecha(c)"
              >
                <div class="cable-conector"></div>
                <div class="cable-strip" :style="{ backgroundColor: COLOR_HEX[c] }"></div>
              </button>
            </div>
          </div>
          <button class="btn-confirmar mt-cables" @click="enviarCables">Conectar</button>
        </div>

        <div v-else-if="panel.mecanica === 'secuencia-botones'" class="zona-secuencia">
          <div class="visor">{{ secuenciaElegida.join(' → ') || 'Esperando secuencia...' }}</div>
          <div class="grid-botones-seq">
            <button v-for="op in panel.config?.opciones" :key="op" class="btn-seq" :disabled="secuenciaElegida.includes(op)" @click="pulsarBotonSecuencia(op)">
              {{ op }}
            </button>
          </div>
          <div class="acciones-fila">
            <button class="btn-secundario" @click="reiniciarSecuencia">Reset</button>
            <button class="btn-confirmar" @click="enviarSecuencia">Ejecutar</button>
          </div>
        </div>

        <div v-else-if="panel.mecanica === 'codigo-numerico'" class="zona-pin">
          <div class="visor-pin">{{ codigoPin.padEnd(panel.config?.longitud || 4, '•') }}</div>
          <div class="teclado-pin">
            <button v-for="n in [1,2,3,4,5,6,7,8,9]" :key="n" class="tecla" @click="agregarDigito(n)">{{ n }}</button>
            <button class="tecla tecla-borrar" @click="borrarPin">C</button>
            <button class="tecla" @click="agregarDigito(0)">0</button>
            <button class="tecla tecla-ok" @click="enviarPin">OK</button>
          </div>
        </div>

        <div v-else-if="panel.mecanica === 'interruptores'" class="zona-interruptores">
          <div v-for="nombre in panel.config?.interruptores" :key="nombre" class="fila-interruptor">
            <span>{{ nombre }}</span>
            <button class="btn-switch" :class="{'is-on': interruptoresEstado[nombre]}" @click="alternarInterruptor(nombre)">
              {{ interruptoresEstado[nombre] ? 'ON' : 'OFF' }}
            </button>
          </div>
          <button class="btn-confirmar" @click="enviarInterruptores">Salvar Config</button>
        </div>

        <div v-else-if="panel.mecanica === 'sliders'" class="zona-sliders">
          <div v-for="ctrl in panel.config?.controles" :key="ctrl.id" class="fila-slider">
            <div class="slider-cabecera">
              <span>{{ ctrl.etiqueta }}</span>
              <strong>{{ slidersValores[ctrl.id] }}</strong>
            </div>
            <input v-model.number="slidersValores[ctrl.id]" type="range" :min="ctrl.min" :max="ctrl.max" />
          </div>
          <button class="btn-confirmar" @click="enviarSliders">Sincronizar</button>
        </div>

        <div v-else-if="panel.mecanica === 'diales'" class="zona-diales">
          <div class="grid-diales">
            <div v-for="(dial, idx) in panel.config?.diales" :key="idx" class="dial-container">
              <span class="dial-label">{{ dial }}</span>
              <button class="dial-btn" :style="{ transform: `rotate(${dialesValores[idx]}deg)` }" @click="rotarDial(idx)">
                <div class="dial-marker"></div>
              </button>
            </div>
          </div>
          <button class="btn-confirmar" @click="enviarDiales">Calibrar Válvulas</button>
        </div>

        <div v-else-if="panel.mecanica === 'patron'" class="zona-patron">
          <div class="patron-matriz">
            <button v-for="n in 9" :key="n" class="patron-btn" :class="{ activo: patronValores.includes(n-1) }" @click="togglePatron(n-1)"></button>
          </div>
          <button class="btn-confirmar" @click="enviarPatron">Fijar Matriz</button>
        </div>

        <div v-else-if="panel.mecanica === 'simbolos'" class="zona-simbolos">
          <div class="visor-simbolos">
            <span v-for="(sym, i) in 3" :key="i" class="sym-slot">{{ simbolosSeleccionados[i] || '_' }}</span>
          </div>
          <div class="grid-simbolos">
            <button v-for="sym in panel.config?.opciones" :key="sym" class="sym-btn" :disabled="simbolosSeleccionados.includes(sym)" @click="addSimbolo(sym)">
              {{ sym }}
            </button>
          </div>
          <div class="acciones-fila">
            <button class="btn-secundario" @click="clearSimbolos">Limpiar</button>
            <button class="btn-confirmar" @click="enviarSimbolos">Confirmar Runas</button>
          </div>
        </div>

        <p v-if="feedbackLocal" class="error-feedback">{{ feedbackLocal }}</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.fondo { position: fixed; inset: 0; background: rgba(2, 6, 23, 0.85); display: grid; place-items: center; z-index: 1000; }
.modal-scifi { background: #0f172a; color: #e2e8f0; border: 2px solid #38bdf8; padding: 20px; border-radius: 8px; width: min(460px, 92vw); font-family: monospace; box-shadow: 0 0 20px rgba(56, 189, 248, 0.2); }
.modal-cabecera { display: flex; justify-content: space-between; border-bottom: 1px solid #1e293b; padding-bottom: 12px; margin-bottom: 16px; }
.titulo-grupo { display: flex; gap: 10px; align-items: center; }
.icono-titulo { width: 24px; color: #38bdf8; }
.modal-cabecera h2 { margin: 0; font-size: 1.1rem; color: #38bdf8; letter-spacing: 1px; }
.averia { margin: 2px 0 0; color: #94a3b8; font-size: 0.85rem; }
.btn-icono-cerrar { background: transparent; border: 1px solid #1e293b; color: #64748b; padding: 5px; cursor: pointer; border-radius: 4px; }
.btn-icono-cerrar:hover { color: #f8fafc; border-color: #fca5a5; }
.icono-sm { width: 20px; height: 20px; }
.descripcion { color: #94a3b8; font-size: 0.9rem; margin-bottom: 15px; }

.cables-tablero {
  display: flex; justify-content: space-between; background: #020617; border: 2px solid #1e293b; border-radius: 8px; padding: 20px;
}
.col-izq, .col-der { display: flex; flex-direction: column; gap: 20px; }
.cable-punto {
  display: flex; align-items: center; background: transparent; border: none; padding: 0; cursor: pointer; height: 30px; position: relative;
}
.cable-strip {
  width: 40px; height: 16px; box-shadow: inset 0 -4px 0 rgba(0,0,0,0.3); border: 1px solid #000;
}
.cable-conector {
  width: 14px; height: 24px; background: #94a3b8; border: 2px solid #334155; box-shadow: inset -2px 0 0 rgba(255,255,255,0.4); border-radius: 2px;
}
.cable-punto.izq.activo .cable-conector { background: #fde047; box-shadow: 0 0 10px #facc15; border-color: #ca8a04; }
.cable-punto.izq.conectado .cable-strip { opacity: 0.5; }
.cable-punto.der { opacity: 0.5; }
.cable-punto.der.target-activo { opacity: 1; animation: pulse-target 1s infinite; cursor: crosshair; }
.mt-cables { margin-top: 15px; }
@keyframes pulse-target { 0% { transform: scale(1); } 50% { transform: scale(1.1); } 100% { transform: scale(1); } }

.acciones-fila { display: flex; gap: 10px; margin-top: 10px; }
.btn-confirmar { width: 100%; background: rgba(56, 189, 248, 0.1); color: #38bdf8; border: 1px solid #38bdf8; padding: 10px; font-family: monospace; font-size: 1rem; cursor: pointer; transition: 0.2s; border-radius: 4px; }
.btn-confirmar:hover { background: #38bdf8; color: #0f172a; }
.btn-secundario { background: #1e293b; color: #94a3b8; border: 1px solid #334155; padding: 10px; font-family: inherit; cursor: pointer; border-radius: 4px; }
.visor, .visor-pin, .visor-simbolos { background: #020617; border: 1px solid #1e293b; padding: 12px; text-align: center; color: #38bdf8; margin-bottom: 15px; letter-spacing: 2px; font-size: 1.1rem; border-radius: 4px; }

.grid-botones-seq { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.btn-seq, .tecla { background: #1e293b; border: 1px solid #334155; color: #e2e8f0; padding: 12px; font-family: monospace; cursor: pointer; border-radius: 4px; }
.btn-seq:hover, .tecla:hover { border-color: #38bdf8; }
.teclado-pin { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; max-width: 200px; margin: 0 auto; }
.tecla-borrar { color: #f87171; } .tecla-ok { color: #34d399; border-color: #34d399; }

.fila-interruptor, .fila-slider { display: flex; justify-content: space-between; align-items: center; background: #1e293b; padding: 10px; border: 1px solid #334155; margin-bottom: 8px; border-radius: 4px; }
.btn-switch { padding: 5px 15px; background: #0f172a; color: #64748b; border: 1px solid #475569; cursor: pointer; border-radius: 4px; }
.btn-switch.is-on { background: #34d399; color: #022c22; border-color: #34d399; }
.slider-cabecera strong { color: #38bdf8; } 
input[type='range'] { width: 100%; accent-color: #38bdf8; margin-top: 8px; }

.grid-diales { display: flex; justify-content: space-around; margin-bottom: 20px; }
.dial-container { text-align: center; } 
.dial-label { display: block; font-size: 0.8rem; color: #94a3b8; margin-bottom: 8px; }
.dial-btn { width: 60px; height: 60px; border-radius: 50%; background: #1e293b; border: 2px solid #38bdf8; cursor: pointer; position: relative; transition: transform 0.2s; }
.dial-marker { position: absolute; top: 5px; left: 50%; transform: translateX(-50%); width: 6px; height: 12px; background: #38bdf8; border-radius: 2px; }

.patron-matriz { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; width: 150px; margin: 0 auto 20px; }
.patron-btn { width: 45px; height: 45px; background: #1e293b; border: 1px solid #334155; cursor: pointer; border-radius: 4px; }
.patron-btn.activo { background: #38bdf8; border-color: #bae6fd; box-shadow: 0 0 10px #38bdf8; }

.sym-slot { margin: 0 10px; font-size: 1.5rem; }
.grid-simbolos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.sym-btn { background: #1e293b; border: 1px solid #334155; font-size: 1.5rem; padding: 10px; color: #38bdf8; cursor: pointer; border-radius: 4px; }
.sym-btn:hover:not(:disabled) { background: rgba(56, 189, 248, 0.2); }

.error-feedback { color: #f87171; text-align: center; margin-top: 15px; font-weight: bold; }
</style>