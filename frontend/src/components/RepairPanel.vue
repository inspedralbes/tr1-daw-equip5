<script setup>
import { ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { bus } from '@/game/bus'

const props = defineProps({ 
  panel: { type: Object, required: true }, 
  errorMsg: { type: String, default: '' },
  fallos: { type: Number, default: 0 }, // #153: sube en cada intento fallido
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

// #153: en cada intento fallido el panel se sacude una vez. Se mira el contador
// y no el texto, porque el error puede repetir el mismo mensaje.
const sacudir = ref(false)
watch(
  () => props.fallos,
  () => {
    sacudir.value = false
    requestAnimationFrame(() => (sacudir.value = true)) // reinicia la animación
  },
)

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

// Accesibilidad del diálogo: foco dentro al abrir, Tab no se escapa y al cerrar
// el foco vuelve a donde estaba.
const dialogo = ref(null)
let focoAnterior = null
const ENFOCABLES = 'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'

function cerrar() { emit('close') }
function alPulsarTecla(e) {
  if (e.key === 'Escape') return cerrar()
  if (e.key !== 'Tab' || !dialogo.value) return
  const lista = [...dialogo.value.querySelectorAll(ENFOCABLES)]
  if (lista.length === 0) return
  const primero = lista[0]
  const ultimo = lista[lista.length - 1]
  if (e.shiftKey && document.activeElement === primero) {
    e.preventDefault()
    ultimo.focus()
  } else if (!e.shiftKey && document.activeElement === ultimo) {
    e.preventDefault()
    primero.focus()
  }
}

onMounted(async () => {
  focoAnterior = document.activeElement
  bus.emit('player:freeze', true)
  window.addEventListener('keydown', alPulsarTecla)
  await nextTick()
  // el primer control de la mecánica (no el botón de cerrar)
  const primerControl = dialogo.value?.querySelector('.cuerpo ' + ENFOCABLES)
  ;(primerControl || dialogo.value)?.focus()
})
onBeforeUnmount(() => {
  bus.emit('player:freeze', false)
  window.removeEventListener('keydown', alPulsarTecla)
  if (focoAnterior instanceof HTMLElement && document.contains(focoAnterior)) focoAnterior.focus()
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
  <div class="velo" @click.self="cerrar">
    <section
      ref="dialogo"
      class="terminal"
      :class="{ sacudir }"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reparacion-titulo"
      aria-describedby="reparacion-descripcion"
      tabindex="-1"
      @animationend="sacudir = false"
    >
      <header class="terminal-cabecera">
        <div class="titulo-grupo">
          <svg class="icono-titulo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
          </svg>
          <div>
            <p class="etiqueta-consola">Consola de reparación · {{ panel.sala }}</p>
            <h2 id="reparacion-titulo">{{ panel.titulo }}</h2>
          </div>
        </div>
        <button type="button" class="btn btn-icono" aria-label="Cerrar panel de reparación (Esc)" @click="cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <line x1="18" x2="6" y1="6" y2="18" />
            <line x1="6" x2="18" y1="6" y2="18" />
          </svg>
        </button>
      </header>

      <div class="cuerpo">
        <p id="reparacion-descripcion" class="descripcion">{{ panel.descripcion }}</p>

        <div v-if="panel.mecanica === 'cables'" class="mecanica">
          <div class="cables-tablero">
            <!-- Columna Izquierda -->
            <div class="col-izq">
              <button 
                v-for="(c, idx) in panel.config?.colores" :key="'izq-'+c" 
                class="cable-punto izq" 
                :class="{ 'activo': cableSeleccionado === c, 'conectado': conexionesCables[c] }" 
                @click="seleccionarIzquierda(c)"
                :aria-label="`Cable ${c}`"
              >
                <div class="cable-strip" :style="{ backgroundColor: COLOR_HEX[c] }"></div>
                <div class="cable-conector"></div>
              </button>
            </div>
            
            <!-- Columna Derecha -->
            <div class="col-der">
              <button 
                v-for="(c, idx) in panel.config?.colores" :key="'der-'+c" 
                class="cable-punto der" 
                :class="{ 'target-activo': cableSeleccionado }"
                :disabled="!cableSeleccionado" 
                @click="conectarDerecha(c)"
                :aria-label="`Conectar al puerto ${c}`"
              >
                <div class="cable-conector"></div>
                <div class="cable-strip" :style="{ backgroundColor: COLOR_HEX[c] }"></div>
              </button>
            </div>
          </div>
          <button type="button" class="btn btn-primario confirmar mt-cables" @click="enviarCables">Conectar</button>
        </div>

        <div v-else-if="panel.mecanica === 'secuencia-botones'" class="mecanica">
          <output class="visor">{{ secuenciaElegida.join(' → ') || 'Esperando secuencia…' }}</output>
          <div class="grid-2">
            <button
              v-for="op in panel.config?.opciones"
              :key="op"
              type="button"
              class="btn"
              :disabled="secuenciaElegida.includes(op)"
              @click="pulsarBotonSecuencia(op)"
            >
              {{ op }}
            </button>
          </div>
          <div class="acciones">
            <button type="button" class="btn" @click="reiniciarSecuencia">Reiniciar</button>
            <button type="button" class="btn btn-primario confirmar" @click="enviarSecuencia">Ejecutar</button>
          </div>
        </div>

        <div v-else-if="panel.mecanica === 'codigo-numerico'" class="mecanica">
          <output class="visor visor-pin" aria-label="Código introducido">
            {{ codigoPin.padEnd(panel.config?.longitud || 4, '•') }}
          </output>
          <div class="teclado" role="group" aria-label="Teclado numérico">
            <button v-for="n in [1, 2, 3, 4, 5, 6, 7, 8, 9]" :key="n" type="button" class="btn tecla-num" @click="agregarDigito(n)">
              {{ n }}
            </button>
            <button type="button" class="btn tecla-num tecla-borrar" aria-label="Borrar código" @click="borrarPin">C</button>
            <button type="button" class="btn tecla-num" @click="agregarDigito(0)">0</button>
            <button type="button" class="btn btn-primario tecla-num" aria-label="Enviar código" @click="enviarPin">OK</button>
          </div>
        </div>

        <div v-else-if="panel.mecanica === 'interruptores'" class="mecanica">
          <div v-for="nombre in panel.config?.interruptores" :key="nombre" class="fila">
            <span>{{ nombre }}</span>
            <button
              type="button"
              class="btn interruptor"
              :class="{ encendido: interruptoresEstado[nombre] }"
              role="switch"
              :aria-checked="!!interruptoresEstado[nombre]"
              :aria-label="nombre"
              @click="alternarInterruptor(nombre)"
            >
              {{ interruptoresEstado[nombre] ? 'ON' : 'OFF' }}
            </button>
          </div>
          <button type="button" class="btn btn-primario confirmar" @click="enviarInterruptores">Guardar configuración</button>
        </div>

        <div v-else-if="panel.mecanica === 'sliders'" class="mecanica">
          <label v-for="ctrl in panel.config?.controles" :key="ctrl.id" class="fila fila-slider">
            <span class="slider-cabecera">
              <span>{{ ctrl.etiqueta }}</span>
              <strong>{{ slidersValores[ctrl.id] }}</strong>
            </span>
            <input v-model.number="slidersValores[ctrl.id]" type="range" :min="ctrl.min" :max="ctrl.max" />
          </label>
          <button type="button" class="btn btn-primario confirmar" @click="enviarSliders">Sincronizar</button>
        </div>

        <div v-else-if="panel.mecanica === 'diales'" class="mecanica">
          <div class="grid-diales">
            <div v-for="(dial, idx) in panel.config?.diales" :key="idx" class="dial">
              <span class="etiqueta-consola">{{ dial }}</span>
              <button
                type="button"
                class="dial-btn"
                :style="{ transform: `rotate(${dialesValores[idx]}deg)` }"
                :aria-label="`${dial}: ${dialesValores[idx]} grados. Pulsa para girar 90`"
                @click="rotarDial(idx)"
              >
                <span class="dial-marca"></span>
              </button>
              <span class="dial-valor">{{ dialesValores[idx] }}º</span>
            </div>
          </div>
          <button type="button" class="btn btn-primario confirmar" @click="enviarDiales">Calibrar válvulas</button>
        </div>

        <div v-else-if="panel.mecanica === 'patron'" class="mecanica">
          <div class="matriz" role="group" aria-label="Matriz de nodos">
            <button
              v-for="n in 9"
              :key="n"
              type="button"
              class="nodo"
              :class="{ activo: patronValores.includes(n - 1) }"
              :aria-pressed="patronValores.includes(n - 1)"
              :aria-label="`Nodo ${n}`"
              @click="togglePatron(n - 1)"
            >
              {{ n }}
            </button>
          </div>
          <button type="button" class="btn btn-primario confirmar" @click="enviarPatron">Fijar matriz</button>
        </div>

        <div v-else-if="panel.mecanica === 'simbolos'" class="mecanica">
          <output class="visor visor-simbolos">
            <span v-for="(sym, i) in 3" :key="i" class="hueco">{{ simbolosSeleccionados[i] || '_' }}</span>
          </output>
          <div class="grid-3">
            <button
              v-for="sym in panel.config?.opciones"
              :key="sym"
              type="button"
              class="btn simbolo"
              :disabled="simbolosSeleccionados.includes(sym)"
              @click="addSimbolo(sym)"
            >
              {{ sym }}
            </button>
          </div>
          <div class="acciones">
            <button type="button" class="btn" @click="clearSimbolos">Limpiar</button>
            <button type="button" class="btn btn-primario confirmar" @click="enviarSimbolos">Confirmar runas</button>
          </div>
        </div>

        <!-- El error aparece justo debajo de la acción que lo ha provocado -->
        <p v-if="feedbackLocal" class="mensaje-error" role="alert">{{ feedbackLocal }}</p>
      </div>

      <footer class="terminal-pie">
        <span><kbd class="tecla-atajo">Esc</kbd> cerrar</span>
        <span>El manual de esta avería está en la consola de Comunicaciones</span>
      </footer>
    </section>
  </div>
</template>

<style scoped>
/* #153: sacudida corta al fallar (base.css la anula con «reducir movimiento») */
.terminal.sacudir {
  animation: sacudida 0.35s ease-in-out 1;
  border-color: var(--c-rojo);
}

@keyframes sacudida {
  20%,
  60% {
    transform: translateX(-6px);
  }
  40%,
  80% {
    transform: translateX(6px);
  }
}

.terminal {
  display: flex;
  flex-direction: column;
  width: min(520px, 100%);
  max-height: min(720px, calc(100dvh - var(--sp-6)));
  background: var(--c-superficie);
  border: 1px solid var(--c-cian);
  border-radius: var(--radio-2);
  box-shadow: var(--sombra);
}

.terminal:focus {
  outline: none;
}

.terminal-cabecera {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--sp-3);
  padding: var(--sp-4);
  border-bottom: var(--borde);
}

.titulo-grupo {
  display: flex;
  align-items: flex-start;
  gap: var(--sp-3);
  min-width: 0;
}

.icono-titulo {
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  margin-top: 2px;
  color: var(--c-cian);
}

.terminal-cabecera h2 {
  font-size: var(--texto-lg);
}

.cuerpo {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  padding: var(--sp-4);
  overflow-y: auto;
}

.descripcion {
  color: var(--c-texto-2);
}

.mecanica {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}

.acciones {
  display: grid;
  grid-template-columns: 1fr 2fr;
  gap: var(--sp-2);
}

.confirmar {
  width: 100%;
}

.visor {
  display: block;
  padding: var(--sp-3);
  background: var(--c-fondo-hundido);
  border: var(--borde);
  border-radius: var(--radio-1);
  color: var(--c-cian);
  font-family: var(--fuente-mono);
  font-size: var(--texto-lg);
  letter-spacing: 0.12em;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--sp-2);
}

.grid-3 {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--sp-2);
}

/* CABLES (AMONG US FUSIONADO CON DEV) */
.cables-tablero {
  display: flex;
  justify-content: space-between;
  background: var(--c-fondo-hundido);
  border: 1px solid var(--c-borde-control);
  border-radius: var(--radio-1);
  padding: var(--sp-4);
}

.col-izq, .col-der {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
}

.cable-punto {
  display: flex;
  align-items: center;
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
  height: 30px;
  position: relative;
}

.cable-strip {
  width: 40px;
  height: 16px;
  box-shadow: inset 0 -4px 0 rgba(0, 0, 0, 0.3);
  border: 1px solid var(--c-fondo-hundido);
}

.cable-conector {
  width: 14px;
  height: 24px;
  background: var(--c-texto-3);
  border: 2px solid var(--c-borde);
  box-shadow: inset -2px 0 0 rgba(255, 255, 255, 0.4);
  border-radius: 2px;
}

.cable-punto.izq.activo .cable-conector {
  background: var(--c-ambar);
  box-shadow: 0 0 10px var(--c-ambar);
  border-color: #ca8a04;
}

.cable-punto.izq.conectado .cable-strip {
  opacity: 0.5;
}

.cable-punto.der {
  opacity: 0.5;
}

.cable-punto.der.target-activo {
  opacity: 1;
  animation: pulse-target 1s infinite;
  cursor: crosshair;
}

.mt-cables {
  margin-top: var(--sp-2);
}

@keyframes pulse-target {
  0% { transform: scale(1); }
  50% { transform: scale(1.1); }
  100% { transform: scale(1); }
}

/* Teclado numérico */
.teclado {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--sp-2);
  width: min(240px, 100%);
  margin: 0 auto;
}

.tecla-num {
  min-height: 48px;
  font-family: var(--fuente-mono);
  font-size: var(--texto-lg);
}

.tecla-borrar {
  color: var(--c-ambar);
}

/* Interruptores y deslizadores */
.fila {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  padding: var(--sp-2) var(--sp-3);
  background: var(--c-fondo-hundido);
  border: var(--borde);
  border-radius: var(--radio-1);
}

.interruptor {
  min-width: 72px;
  font-family: var(--fuente-mono);
}

.interruptor.encendido {
  background: var(--c-cian);
  border-color: var(--c-cian);
  color: var(--c-sobre-cian);
}

.fila-slider {
  flex-direction: column;
  align-items: stretch;
}

.slider-cabecera {
  display: flex;
  justify-content: space-between;
}

.slider-cabecera strong {
  color: var(--c-cian);
  font-family: var(--fuente-mono);
  font-variant-numeric: tabular-nums;
}

input[type='range'] {
  width: 100%;
  accent-color: var(--c-cian);
}

/* Diales */
.grid-diales {
  display: flex;
  justify-content: space-around;
  gap: var(--sp-3);
}

.dial {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--sp-2);
}

.dial-btn {
  position: relative;
  width: 64px;
  height: 64px;
  border: 2px solid var(--c-cian);
  border-radius: 50%;
  background: var(--c-fondo-hundido);
  transition: transform var(--t-media);
}

.dial-marca {
  position: absolute;
  top: 6px;
  left: 50%;
  width: 6px;
  height: 14px;
  transform: translateX(-50%);
  border-radius: 2px;
  background: var(--c-cian);
}

.dial-valor {
  font-family: var(--fuente-mono);
  font-size: var(--texto-sm);
  color: var(--c-texto-2);
}

/* Patrón */
.matriz {
  display: grid;
  grid-template-columns: repeat(3, 52px);
  gap: var(--sp-2);
  margin: 0 auto;
}

.nodo {
  height: 52px;
  background: var(--c-fondo-hundido);
  border: 1px solid var(--c-borde-control);
  border-radius: var(--radio-1);
  color: var(--c-texto-3);
  font-family: var(--fuente-mono);
}

.nodo:hover {
  border-color: var(--c-cian);
}

.nodo.activo {
  background: var(--c-cian);
  border-color: var(--c-cian);
  color: var(--c-sobre-cian);
}

/* Símbolos */
.visor-simbolos {
  display: flex;
  justify-content: center;
  gap: var(--sp-4);
}

.hueco {
  min-width: 1.5em;
  font-size: var(--texto-xl);
}

.simbolo {
  min-height: 52px;
  font-size: var(--texto-xl);
  color: var(--c-cian);
}

.terminal-pie {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--sp-2) var(--sp-4);
  padding: var(--sp-3) var(--sp-4);
  border-top: var(--borde);
  font-size: var(--texto-xs);
  color: var(--c-texto-3);
}

.terminal-pie span {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
}
</style>