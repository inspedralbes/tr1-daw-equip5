<script setup>
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { ref, computed } from 'vue'
import { socket } from '@/services/socket'
import CamaraPreview from '@/components/CamaraPreview.vue'

const user = useUserStore()
const router = useRouter()

const colores = ['#e57373', '#64b5f6', '#81c784', '#ffd54f', '#ba68c8', '#ff8a65']
// Nombre de cada color para lectores de pantalla
const NOMBRE_COLOR = {
  '#e57373': 'Coral',
  '#64b5f6': 'Azul',
  '#81c784': 'Verde',
  '#ffd54f': 'Amarillo',
  '#ba68c8': 'Violeta',
  '#ff8a65': 'Naranja',
}

const nombre = ref(user.name)
const color = ref(user.color)
const tocado = ref(false)

const nombreLimpio = computed(() => nombre.value.trim())

const error = computed(() => {
  if (nombreLimpio.value.length === 0) return 'Escribe tu nombre'
  if (nombreLimpio.value.length < 2) return 'Mínimo 2 caracteres'
  if (nombreLimpio.value.length > 16) return 'Máximo 16 caracteres'
  if (!/^[\p{L}\d _-]+$/u.test(nombreLimpio.value)) return 'Solo letras, números, - y _'
  return ''
})

const esValido = computed(() => error.value === '')

function embarcar() {
  tocado.value = true
  if (!esValido.value) return // por si acaso

  user.name = nombreLimpio.value
  user.color = color.value

  if (socket.connected) {
    socket.emit('user:hello', { name: user.name, avatar: user.color })
  } else {
    socket.connect()
  }

  router.push('/hangar')
}
</script>

<template>
  <main class="entrada">
    <section class="embarque" aria-labelledby="titulo-juego">
      <header class="embarque-cabecera">
        <p class="etiqueta-consola">Control de embarque</p>
        <h1 id="titulo-juego">Alerta Roja</h1>
        <p class="lema">Prepárate para subir a bordo: elige tu nombre, el color del traje y prueba la cámara.</p>
      </header>

      <div class="embarque-cuerpo">
        <form class="formulario" novalidate @submit.prevent="embarcar">
          <div class="campo">
            <label for="nombre">Nombre del tripulante</label>
            <input
              id="nombre"
              v-model="nombre"
              class="entrada-texto"
              maxlength="16"
              autocomplete="nickname"
              autofocus
              :aria-invalid="tocado && !!error"
              aria-describedby="nombre-ayuda nombre-error"
              @blur="tocado = true"
            />
            <p id="nombre-ayuda" class="ayuda">Entre 2 y 16 caracteres: letras, números, - y _</p>
            <p v-if="tocado && error" id="nombre-error" class="mensaje-error" role="alert">{{ error }}</p>
          </div>

          <fieldset class="campo">
            <legend class="campo-etiqueta">Color del traje</legend>
            <div class="colores">
              <button
                v-for="c in colores"
                :key="c"
                type="button"
                class="color"
                :class="{ elegido: c === color }"
                :style="{ '--muestra': c }"
                :aria-pressed="c === color"
                :aria-label="NOMBRE_COLOR[c]"
                :title="NOMBRE_COLOR[c]"
                @click="color = c"
              ></button>
            </div>
          </fieldset>

          <div class="tarjeta-tripulante" aria-live="polite">
            <div class="avatar" :style="{ '--muestra': color }" aria-hidden="true">
              {{ (nombreLimpio || '?').charAt(0).toUpperCase() }}
            </div>
            <div>
              <span class="etiqueta-consola">Tripulante</span>
              <p class="nombre-vista">{{ nombreLimpio || 'Tu nombre' }}</p>
            </div>
          </div>

          <button type="submit" class="btn btn-primario btn-grande embarcar" :disabled="!esValido">
            Embarcar
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          </button>
        </form>

        <section class="camara" aria-labelledby="titulo-camara">
          <h2 id="titulo-camara" class="etiqueta-consola">Cámara y micrófono</h2>
          <CamaraPreview />
        </section>
      </div>
    </section>
  </main>
</template>

<style scoped>
.entrada {
  display: grid;
  place-items: center;
  min-height: 100vh;
  min-height: 100dvh;
  padding: var(--sp-5) var(--sp-4);
}

.embarque {
  width: min(880px, 100%);
  background: var(--c-superficie);
  border: var(--borde);
  border-top: 3px solid var(--c-cian);
  border-radius: var(--radio-2);
  box-shadow: var(--sombra);
}

.embarque-cabecera {
  padding: var(--sp-5) var(--sp-5) var(--sp-4);
  border-bottom: var(--borde);
}

.embarque-cabecera h1 {
  margin: var(--sp-1) 0 var(--sp-2);
  font-size: var(--texto-xxl);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.lema {
  color: var(--c-texto-2);
}

.embarque-cuerpo {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 320px);
  gap: var(--sp-5);
  padding: var(--sp-5);
}

.formulario {
  display: flex;
  flex-direction: column;
  gap: var(--sp-5);
}

fieldset {
  border: none;
  padding: 0;
}

legend {
  margin-bottom: var(--sp-2);
}

.ayuda {
  font-size: var(--texto-xs);
  color: var(--c-texto-3);
}

.colores {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-3);
}

.color {
  width: 40px;
  height: 40px;
  border: 2px solid var(--c-fondo-hundido);
  border-radius: 50%;
  background: var(--muestra);
  box-shadow: 0 0 0 1px var(--c-borde-control);
  transition: transform var(--t-rapida);
}

.color:hover {
  transform: scale(1.06);
}

.color.elegido {
  box-shadow:
    0 0 0 2px var(--c-fondo-hundido),
    0 0 0 4px var(--c-cian);
}

.tarjeta-tripulante {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-3);
  background: var(--c-fondo-hundido);
  border: var(--borde);
  border-radius: var(--radio-1);
}

.avatar {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  flex-shrink: 0;
  border: 4px solid var(--muestra);
  border-radius: 50%;
  background: var(--c-superficie);
  font-size: var(--texto-lg);
  font-weight: 700;
}

.nombre-vista {
  font-size: var(--texto-lg);
  font-weight: 700;
  overflow-wrap: anywhere;
}

.embarcar {
  align-self: flex-start;
  min-width: 200px;
}

.camara {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}

@media (max-width: 720px) {
  .embarque-cuerpo {
    grid-template-columns: minmax(0, 1fr);
  }

  .embarque-cabecera,
  .embarque-cuerpo {
    padding: var(--sp-4);
  }

  .embarque-cabecera h1 {
    font-size: var(--texto-xl);
  }

  .embarcar {
    align-self: stretch;
  }
}
</style>
