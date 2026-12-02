<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { bus } from '@/game/bus'

const props = defineProps({
  panel: { type: Object, required: true },
  errorMsg: { type: String, default: '' },
})

const emit = defineEmits(['close', 'attempt'])

const COLOR_HEX = {
  rojo: '#ef4444',
  azul: '#3b82f6',
  amarillo: '#eab308',
  verde: '#10b981',
  naranja: '#f97316',
  blanco: '#f8fafc',
}

// Estado para cada una de las 5 mecánicas
const conexionesCables = ref({})
const cableSeleccionado = ref(null)
const secuenciaElegida = ref([])
const codigoPin = ref('')
const interruptoresEstado = ref({})
const slidersValores = ref({})
const feedbackLocal = ref('')

watch(
  () => props.errorMsg,
  (nuevo) => {
    feedbackLocal.value = nuevo || ''
  }
)

watch(
  () => props.panel,
  (p) => {
    if (!p) return
    feedbackLocal.value = ''
    conexionesCables.value = {}
    cableSeleccionado.value = null
    secuenciaElegida.value = []
    codigoPin.value = ''
    interruptoresEstado.value = {}
    slidersValores.value = {}

    if (p.mecanica === 'interruptores') {
      for (const nombre of p.config?.interruptores || []) {
        interruptoresEstado.value[nombre] = false
      }
    } else if (p.mecanica === 'sliders') {
      for (const c of p.config?.controles || []) {
        slidersValores.value[c.id] = Math.round((c.min + c.max) / 2)
      }
    }
  },
  { immediate: true }
)

function cerrar() {
  emit('close')
}

function seleccionarIzquierda(color) {
  cableSeleccionado.value = cableSeleccionado.value === color ? null : color
}

function conectarDerecha(colorDestino) {
  if (!cableSeleccionado.value) return
  conexionesCables.value = {
    ...conexionesCables.value,
    [cableSeleccionado.value]: colorDestino,
  }
  cableSeleccionado.value = null
}

function enviarCables() {
  const colores = props.panel.config?.colores || []
  if (colores.some((c) => !conexionesCables.value[c])) {
    feedbackLocal.value = 'Conecta todos los cables antes de confirmar.'
    return
  }
  emit('attempt', { ...conexionesCables.value })
}

function pulsarBotonSecuencia(opcion) {
  if (secuenciaElegida.value.includes(opcion)) return
  secuenciaElegida.value = [...secuenciaElegida.value, opcion]
}

function reiniciarSecuencia() {
  secuenciaElegida.value = []
  feedbackLocal.value = ''
}

function enviarSecuencia() {
  emit('attempt', [...secuenciaElegida.value])
}

function agregarDigito(d) {
  const maxLen = props.panel.config?.longitud || 4
  if (codigoPin.value.length < maxLen) {
    codigoPin.value += String(d)
  }
}

function borrarPin() {
  codigoPin.value = ''
  feedbackLocal.value = ''
}

function enviarPin() {
  emit('attempt', codigoPin.value)
}

function alternarInterruptor(nombre) {
  interruptoresEstado.value[nombre] = !interruptoresEstado.value[nombre]
}

function enviarInterruptores() {
  emit('attempt', { ...interruptoresEstado.value })
}

function enviarSliders() {
  emit('attempt', { ...slidersValores.value })
}

function alPulsarTecla(e) {
  if (e.key === 'Escape') cerrar()
}

onMounted(() => {
  bus.emit('player:freeze', true)
  window.addEventListener('keydown', alPulsarTecla)
})

onBeforeUnmount(() => {
  bus.emit('player:freeze', false)
  window.removeEventListener('keydown', alPulsarTecla)
})
</script>

<template>
  <div class="fondo" @click.self="cerrar">
    <section class="modal" role="dialog" aria-modal="true" :aria-label="panel.titulo || 'Consola de reparación'">
      <header class="modal-cabecera">
        <div class="titulo-grupo">
          <svg class="icono-titulo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
          </svg>
          <div>
            <h2>Consola · {{ panel.sala || panel.nombre }}</h2>
            <p class="averia">{{ panel.titulo || panel.tipo }}</p>
          </div>
        </div>

        <button type="button" class="btn-icono-cerrar" title="Cerrar (Esc)" @click="cerrar">
          <svg class="icono-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" x2="6" y1="6" y2="18" />
            <line x1="6" x2="18" y1="6" y2="18" />
          </svg>
        </button>
      </header>

      <div v-if="panel.lockedForUser" class="bloqueo-lector">
        <svg class="icono-lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
        <h3>Acceso restringido</h3>
        <p>{{ panel.lockReason }}</p>
      </div>

      <div v-else class="cuerpo-mecanica">
        <p class="descripcion">{{ panel.descripcion }}</p>

        <div v-if="panel.mecanica === 'cables'" class="zona-cables">
          <p class="ayuda-sub">Selecciona un terminal izquierdo y conéctalo con su par derecho:</p>
          <div class="grid-cables">
            <div class="columna-cables">
              <button
                v-for="color in panel.config?.colores || []"
                :key="'izq-' + color"
                type="button"
                class="borne"
                :class="{ activo: cableSeleccionado === color, conectado: conexionesCables[color] }"
                @click="seleccionarIzquierda(color)"
              >
                <span class="muestra-color" :style="{ background: COLOR_HEX[color] || color }"></span>
                <span class="texto-color">{{ color }}</span>
                <small v-if="conexionesCables[color]" class="destino-tag">→ {{ conexionesCables[color] }}</small>
              </button>
            </div>

            <div class="columna-cables">
              <button
                v-for="color in panel.config?.colores || []"
                :key="'der-' + color"
                type="button"
                class="borne"
                :disabled="!cableSeleccionado"
                @click="conectarDerecha(color)"
              >
                <span class="muestra-color" :style="{ background: COLOR_HEX[color] || color }"></span>
                <span class="texto-color">{{ color }}</span>
              </button>
            </div>
          </div>

          <button type="button" class="btn-confirmar" @click="enviarCables">
            Confirmar cableado
          </button>
        </div>

        <div v-else-if="panel.mecanica === 'secuencia-botones'" class="zona-secuencia">
          <div class="visor-secuencia">
            <span v-if="secuenciaElegida.length === 0" class="placeholder">
              Pulsa los módulos en el orden del manual…
            </span>
            <span v-else>{{ secuenciaElegida.join(' → ') }}</span>
          </div>

          <div class="grid-botones-seq">
            <button
              v-for="op in panel.config?.opciones || []"
              :key="op"
              type="button"
              class="btn-seq"
              :disabled="secuenciaElegida.includes(op)"
              @click="pulsarBotonSecuencia(op)"
            >
              {{ op }}
            </button>
          </div>

          <div class="acciones-fila">
            <button type="button" class="btn-secundario" @click="reiniciarSecuencia">
              Reiniciar
            </button>
            <button
              type="button"
              class="btn-confirmar"
              :disabled="secuenciaElegida.length !== (panel.config?.opciones?.length || 0)"
              @click="enviarSecuencia"
            >
              Ejecutar secuencia
            </button>
          </div>
        </div>

        <div v-else-if="panel.mecanica === 'codigo-numerico'" class="zona-pin">
          <div class="visor-pin">
            {{ codigoPin.padEnd(panel.config?.longitud || 4, '•') }}
          </div>

          <div class="teclado-pin">
            <button
              v-for="n in [1, 2, 3, 4, 5, 6, 7, 8, 9]"
              :key="n"
              type="button"
              class="tecla"
              @click="agregarDigito(n)"
            >
              {{ n }}
            </button>
            <button type="button" class="tecla tecla-borrar" @click="borrarPin">C</button>
            <button type="button" class="tecla" @click="agregarDigito(0)">0</button>
            <button
              type="button"
              class="tecla tecla-ok"
              :disabled="codigoPin.length !== (panel.config?.longitud || 4)"
              @click="enviarPin"
            >
              OK
            </button>
          </div>
        </div>

        <div v-else-if="panel.mecanica === 'interruptores'" class="zona-interruptores">
          <div
            v-for="nombre in panel.config?.interruptores || []"
            :key="nombre"
            class="fila-interruptor"
          >
            <span>{{ nombre }}</span>
            <button
              type="button"
              class="btn-switch"
              :class="{ 'is-on': interruptoresEstado[nombre] }"
              @click="alternarInterruptor(nombre)"
            >
              {{ interruptoresEstado[nombre] ? 'ON' : 'OFF' }}
            </button>
          </div>

          <button type="button" class="btn-confirmar" @click="enviarInterruptores">
            Aplicar configuración
          </button>
        </div>

        <div v-else-if="panel.mecanica === 'sliders'" class="zona-sliders">
          <div
            v-for="ctrl in panel.config?.controles || []"
            :key="ctrl.id"
            class="fila-slider"
          >
            <div class="slider-cabecera">
              <span>{{ ctrl.etiqueta }}</span>
              <strong>{{ slidersValores[ctrl.id] }}</strong>
            </div>
            <input
              v-model.number="slidersValores[ctrl.id]"
              type="range"
              :min="ctrl.min"
              :max="ctrl.max"
            />
          </div>

          <button type="button" class="btn-confirmar" @click="enviarSliders">
            Calibrar niveles
          </button>
        </div>

        <p v-if="feedbackLocal" class="error-feedback" role="alert">
          {{ feedbackLocal }}
        </p>
      </div>

      <footer class="modal-pie">
        <span class="nota-coop">
          {{ panel.mecanica === 'cables' ? 'Reparación directa' : 'Requiere datos del manual técnico' }}
        </span>
        <button type="button" class="btn-secundario" @click="cerrar">Cerrar (Esc)</button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.fondo {
  position: fixed;
  inset: 0;
  background: rgba(2, 6, 23, 0.72);
  display: grid;
  place-items: center;
  z-index: 1000;
}

.modal {
  background: #1e293b;
  color: #f8fafc;
  border: 2px solid #334155;
  padding: 20px 22px;
  border-radius: 12px;
  width: min(480px, 92vw);
  font-family: sans-serif;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
}

.modal-cabecera {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid #334155;
  margin-bottom: 14px;
}

.titulo-grupo {
  display: flex;
  align-items: center;
  gap: 10px;
}

.icono-titulo {
  width: 22px;
  height: 22px;
  color: #fbbf24;
  flex-shrink: 0;
}

.modal-cabecera h2 {
  margin: 0;
  font-size: 1.08rem;
  color: #f8fafc;
}

.averia {
  margin: 2px 0 0;
  font-size: 0.84rem;
  color: #94a3b8;
}

.btn-icono-cerrar {
  background: transparent;
  border: 1px solid #334155;
  color: #94a3b8;
  border-radius: 6px;
  padding: 5px;
  cursor: pointer;
  display: flex;
}

.btn-icono-cerrar:hover {
  color: #f8fafc;
  border-color: #64748b;
}

.icono-sm {
  width: 15px;
  height: 15px;
}

.bloqueo-lector {
  background: #0f172a;
  border: 1px solid #f59e0b;
  border-radius: 8px;
  padding: 18px;
  text-align: center;
}

.icono-lock {
  width: 28px;
  height: 28px;
  color: #fbbf24;
  margin-bottom: 8px;
}

.bloqueo-lector h3 {
  margin: 0 0 6px;
  font-size: 1rem;
  color: #fbbf24;
}

.bloqueo-lector p {
  margin: 0;
  font-size: 0.88rem;
  color: #cbd5e1;
  line-height: 1.45;
}

.descripcion {
  margin: 0 0 14px;
  font-size: 0.86rem;
  color: #cbd5e1;
  line-height: 1.4;
}

.ayuda-sub {
  margin: 0 0 8px;
  font-size: 0.78rem;
  color: #94a3b8;
}

.grid-cables {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-bottom: 14px;
}

.columna-cables {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.borne {
  display: flex;
  align-items: center;
  gap: 8px;
  background: #0f172a;
  border: 1px solid #334155;
  color: #f8fafc;
  border-radius: 7px;
  padding: 8px 10px;
  font-size: 0.82rem;
  text-transform: capitalize;
  cursor: pointer;
}

.borne.activo {
  border-color: #38bdf8;
  background: rgba(56, 189, 248, 0.14);
}

.borne.conectado {
  border-color: #10b981;
}

.borne:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.muestra-color {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.3);
  flex-shrink: 0;
}

.destino-tag {
  margin-left: auto;
  color: #34d399;
  font-size: 0.72rem;
}

.visor-secuencia,
.visor-pin {
  background: #0f172a;
  border: 1px solid #334155;
  border-radius: 8px;
  padding: 10px 12px;
  font-family: monospace;
  font-size: 0.95rem;
  color: #34d399;
  text-align: center;
  margin-bottom: 12px;
}

.visor-pin {
  font-size: 1.4rem;
  letter-spacing: 0.35em;
}

.placeholder {
  color: #64748b;
  font-family: sans-serif;
  font-size: 0.82rem;
}

.grid-botones-seq {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 12px;
}

.btn-seq {
  background: #0f172a;
  border: 1px solid #334155;
  color: #f8fafc;
  border-radius: 7px;
  padding: 9px;
  font-weight: 600;
  font-size: 0.84rem;
  cursor: pointer;
}

.btn-seq:hover:not(:disabled) {
  border-color: #10b981;
}

.btn-seq:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.teclado-pin {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  max-width: 240px;
  margin: 0 auto 10px;
}

.tecla {
  background: #0f172a;
  border: 1px solid #334155;
  color: #f8fafc;
  border-radius: 7px;
  padding: 10px;
  font-size: 1rem;
  font-weight: 700;
  cursor: pointer;
}

.tecla:hover:not(:disabled) {
  border-color: #38bdf8;
}

.tecla-borrar {
  color: #fca5a5;
}

.tecla-ok {
  background: #059669;
  border-color: #10b981;
}

.tecla-ok:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.zona-interruptores,
.zona-sliders {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 12px;
}

.fila-interruptor {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #0f172a;
  border: 1px solid #334155;
  border-radius: 7px;
  padding: 8px 12px;
  font-size: 0.86rem;
}

.btn-switch {
  min-width: 56px;
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid #475569;
  background: #1e293b;
  color: #94a3b8;
  font-weight: 700;
  font-size: 0.78rem;
  cursor: pointer;
}

.btn-switch.is-on {
  background: rgba(16, 185, 129, 0.2);
  border-color: #10b981;
  color: #34d399;
}

.fila-slider {
  background: #0f172a;
  border: 1px solid #334155;
  border-radius: 7px;
  padding: 8px 12px;
}

.slider-cabecera {
  display: flex;
  justify-content: space-between;
  font-size: 0.84rem;
  margin-bottom: 6px;
}

.slider-cabecera strong {
  color: #34d399;
  font-variant-numeric: tabular-nums;
}

.fila-slider input[type='range'] {
  width: 100%;
  accent-color: #10b981;
}

.acciones-fila {
  display: flex;
  gap: 8px;
}

.btn-confirmar {
  width: 100%;
  background: #059669;
  color: #ffffff;
  border: 1px solid #10b981;
  border-radius: 7px;
  padding: 9px 14px;
  font-weight: 700;
  font-size: 0.86rem;
  cursor: pointer;
}

.btn-confirmar:hover:not(:disabled) {
  background: #047857;
}

.btn-confirmar:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.btn-secundario {
  background: #0f172a;
  color: #cbd5e1;
  border: 1px solid #334155;
  border-radius: 7px;
  padding: 8px 12px;
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
}

.btn-secundario:hover {
  border-color: #64748b;
  color: #f8fafc;
}

.error-feedback {
  margin: 10px 0 0;
  font-size: 0.82rem;
  color: #f87171;
  text-align: center;
}

.modal-pie {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid #334155;
}

.nota-coop {
  font-size: 0.78rem;
  color: #94a3b8;
}
</style>