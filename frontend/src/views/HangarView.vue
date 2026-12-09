<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { socket } from '@/services/socket'
import { useUserStore } from '@/stores/user'
import { usePresenceStore } from '@/stores/presence'
import { useGameStore } from '@/stores/game'

const game = useGameStore()

const router = useRouter()
const user = useUserStore()
const presence = usePresenceStore()

const nombre = ref('')
const tocado = ref(false)
const enviando = ref(false)
const errorServidor = ref('')
const errorNave = ref('')

const nombreLimpio = computed(() => nombre.value.trim())

const error = computed(() => {
  if (nombreLimpio.value.length === 0) return 'Escribe un nombre para la nave'
  if (nombreLimpio.value.length < 3) return 'Mínimo 3 caracteres'
  if (nombreLimpio.value.length > 20) return 'Máximo 20 caracteres'
  if (!/^[\p{L}\d _-]+$/u.test(nombreLimpio.value)) return 'Solo letras, números, - y _'
  return ''
})

const esValido = computed(() => error.value === '')

// La nave en la que estoy. Así no hace falta guardar "en qué nave estoy" por
// otro lado: si estoy en alguna, aparezco en su lista de jugadores.
const miNave = computed(() => presence.estoyEnUnaRoom(user.id))

const miJugador = computed(() =>
  miNave.value?.jugadores.find((j) => j.id === user.id)
)

const soyCapitan = computed(() => miNave.value?.capitanId === user.id)

const todosListos = computed(() =>
  miNave.value ? miNave.value.jugadores.every((j) => j.ready) : false
)

// "Esperando" / "Llena" / "En misión": el servidor manda los datos en crudo
// (enMision, maxPlayers, jugadores) y aquí calculamos la etiqueta a mostrar.
function estadoNave(nave) {
  if (nave.enMision) return 'En misión'
  if (nave.jugadores.length >= nave.maxPlayers) return 'Llena'
  return 'Esperando'
}

function puedeUnirse(nave) {
  return !nave.enMision && nave.jugadores.length < nave.maxPlayers
}

function crearNave() {
  tocado.value = true
  errorServidor.value = ''
  if (!esValido.value || enviando.value) return

  if (!socket.connected) {
    errorServidor.value = 'No hay conexión con el servidor'
    return
  }

  enviando.value = true

  // timeout(5000): si el servidor no responde en 5 s, el callback recibe un error
  // mapId fijo: de momento solo existe el mapa "nave"
  socket
    .timeout(5000)
    .emit('lobby:create-room', { name: nombreLimpio.value, mapId: 'nave' }, (err, respuesta) => {
      enviando.value = false

      if (err) {
        errorServidor.value = 'El servidor no responde. Inténtalo de nuevo'
        return
      }
      if (!respuesta?.ok) {
        errorServidor.value = respuesta?.error?.message || 'No se ha podido crear la nave'
        return
      }

      // No navegamos a ningún sitio: me quedo en el hangar y el panel de mi
      // nave aparece solo, porque ya salgo en su lista de tripulantes.
      nombre.value = ''
      tocado.value = false
    })
}

function unirse(roomId) {
  errorNave.value = ''
  socket.emit('lobby:join-room', { roomId }, (respuesta) => {
    if (!respuesta?.ok) {
      errorNave.value = respuesta?.error?.message || 'No se ha podido unir a la nave'
    }
  })
}

function marcarListo() {
  socket.emit('lobby:ready', { ready: !miJugador.value?.ready })
}

function salirNave() {
  socket.emit('lobby:leave-room')
  game.reset()
}

function despegar() {
  errorNave.value = ''
  socket.emit('lobby:start-game', {}, (respuesta) => {
    if (!respuesta?.ok) {
      errorNave.value = respuesta?.error?.message || 'No se ha podido despegar'
    }
  })
}

// Cuando el capitán despega, el servidor solo avisa a la tripulación de esa
// nave (socket.join de por medio), así que cualquiera que reciba esto va a /nave/:roomId
function irANave(datos) {
  game.start(datos)                      // guardar ANTES de navegar
  router.push(`/nave/${datos.roomId}`)
}

onMounted(() => socket.on('game:started', irANave))
onUnmounted(() => socket.off('game:started', irANave))
</script>

<template>
  <main class="hangar">
    <header class="hangar-cabecera">
      <div>
        <p class="etiqueta-consola">Alerta Roja · Muelle de despegue</p>
        <h1>Hangar</h1>
      </div>
      <div class="yo" aria-label="Tu tripulante">
        <span class="punto" :style="{ '--color-jugador': user.color }" aria-hidden="true"></span>
        <strong>{{ user.name }}</strong>
      </div>
    </header>

    <div class="hangar-cuerpo">
      <div class="columna-principal">
        <!-- ===== Mi nave ===== -->
        <section v-if="miNave" class="panel mi-nave" aria-labelledby="titulo-mi-nave">
          <div class="panel-cabecera">
            <div>
              <p class="etiqueta-consola">Tu nave</p>
              <h2 id="titulo-mi-nave" class="nombre-nave">{{ miNave.name }}</h2>
            </div>
            <span class="insignia" :class="miNave.enMision ? 'insignia-ambar' : 'insignia-cian'">
              {{ miNave.enMision ? 'En misión' : 'Esperando…' }}
            </span>
          </div>

          <ul class="tripulacion" aria-label="Tripulación de la nave">
            <li v-for="j in miNave.jugadores" :key="j.id" class="tripulante">
              <span class="punto" :style="{ '--color-jugador': j.color }" aria-hidden="true"></span>
              <span class="tripulante-nombre">
                {{ j.name }}
                <em v-if="j.id === user.id">(tú)</em>
              </span>
              <span v-if="j.id === miNave.capitanId" class="insignia insignia-neutra">★ Capitán</span>
              <span class="insignia" :class="j.ready ? 'insignia-cian' : 'insignia-neutra'">
                {{ j.ready ? '✔ Listo' : 'No listo' }}
              </span>
            </li>
            <li v-for="n in miNave.maxPlayers - miNave.jugadores.length" :key="'libre' + n" class="tripulante libre">
              Plaza libre
            </li>
          </ul>

          <div class="acciones">
            <button
              type="button"
              class="btn btn-grande"
              :class="{ 'btn-primario': !miJugador?.ready }"
              :aria-pressed="!!miJugador?.ready"
              @click="marcarListo"
            >
              {{ miJugador?.ready ? 'No estoy listo' : 'Estoy listo' }}
            </button>
            <button
              v-if="soyCapitan"
              type="button"
              class="btn btn-grande"
              :class="{ 'btn-primario': todosListos }"
              :disabled="!todosListos"
              aria-describedby="ayuda-despegue"
              @click="despegar"
            >
              🚀 Despegar
            </button>
            <button type="button" class="btn btn-grande btn-salir" @click="salirNave">Salir de la nave</button>
          </div>
          <p id="ayuda-despegue" class="ayuda">
            <template v-if="soyCapitan">
              {{ todosListos ? 'Toda la tripulación está lista: puedes despegar.' : 'Podrás despegar cuando todos estén listos.' }}
            </template>
            <template v-else>Solo el capitán puede despegar.</template>
          </p>
          <p v-if="errorNave" class="mensaje-error" role="alert">{{ errorNave }}</p>
        </section>

        <!-- ===== Crear nave ===== -->
        <section v-else class="panel crear" aria-labelledby="titulo-crear">
          <div class="panel-cabecera">
            <h2 id="titulo-crear" class="panel-titulo">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              Crear nave
            </h2>
          </div>

          <form class="formulario" novalidate @submit.prevent="crearNave">
            <div class="campo">
              <label for="nave">Nombre de la nave</label>
              <div class="fila-crear">
                <input
                  id="nave"
                  v-model="nombre"
                  class="entrada-texto"
                  maxlength="20"
                  autocomplete="off"
                  :aria-invalid="tocado && !!error"
                  aria-describedby="nave-error"
                  @blur="tocado = true"
                />
                <button type="submit" class="btn btn-primario" :disabled="!esValido || enviando">
                  {{ enviando ? 'Creando…' : 'Crear nave' }}
                </button>
              </div>
              <div id="nave-error">
                <p v-if="tocado && error" class="mensaje-error" role="alert">{{ error }}</p>
                <p v-if="errorServidor" class="mensaje-error" role="alert">{{ errorServidor }}</p>
              </div>
            </div>
          </form>
        </section>

        <!-- ===== Naves disponibles ===== -->
        <section class="panel" aria-labelledby="titulo-naves">
          <div class="panel-cabecera">
            <h2 id="titulo-naves" class="panel-titulo">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M3 7h18M3 12h18M3 17h18" />
              </svg>
              Naves disponibles
            </h2>
            <span class="insignia insignia-neutra">{{ presence.rooms.length }}</span>
          </div>

          <p v-if="presence.rooms.length === 0" class="vacio">Todavía no hay naves. ¡Crea la primera!</p>
          <ul v-else class="naves">
            <li v-for="nave in presence.rooms" :key="nave.id" class="nave" :class="{ 'es-mia': miNave?.id === nave.id }">
              <div class="nave-datos">
                <strong>🚀 {{ nave.name }}</strong>
                <p class="detalle">
                  Tripulantes {{ nave.jugadores.length }}/{{ nave.maxPlayers }} ·
                  <span :class="{ 'en-mision': nave.enMision }">{{ estadoNave(nave) }}</span>
                </p>
              </div>
              <span v-if="miNave?.id === nave.id" class="insignia insignia-cian">Tu nave</span>
              <button
                v-else
                type="button"
                class="btn"
                :class="{ 'btn-primario': puedeUnirse(nave) && !miNave }"
                :disabled="!puedeUnirse(nave) || miNave"
                :aria-label="`Unirse a ${nave.name}`"
                @click="unirse(nave.id)"
              >
                Unirse
              </button>
            </li>
          </ul>
          <p v-if="errorNave && !miNave" class="mensaje-error" role="alert">{{ errorNave }}</p>
        </section>
      </div>

      <!-- ===== Conectados ===== -->
      <aside class="panel conectados" aria-labelledby="titulo-conectados">
        <div class="panel-cabecera">
          <h2 id="titulo-conectados" class="panel-titulo">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
            </svg>
            Conectados
          </h2>
          <span class="insignia insignia-neutra">{{ presence.users.length }}</span>
        </div>
        <ul class="lista-conectados">
          <li v-for="u in presence.users" :key="u.id" class="conectado">
            <span class="punto" :style="{ '--color-jugador': u.color }" aria-hidden="true"></span>
            <span>{{ u.name }}</span>
            <em v-if="u.id === user.id">(tú)</em>
          </li>
        </ul>
      </aside>
    </div>
  </main>
</template>

<style scoped>
.hangar {
  width: min(1200px, 100%);
  margin: 0 auto;
  padding: var(--sp-5) var(--sp-4);
}

.hangar-cabecera {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--sp-4);
  margin-bottom: var(--sp-5);
  padding-bottom: var(--sp-4);
  border-bottom: var(--borde);
}

.hangar-cabecera h1 {
  font-size: var(--texto-xxl);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.yo {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  padding: var(--sp-2) var(--sp-3);
  background: var(--c-superficie);
  border: var(--borde);
  border-radius: var(--radio-1);
}

.hangar-cuerpo {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: var(--sp-4);
  align-items: start;
}

.columna-principal {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  min-width: 0;
}

.punto {
  display: inline-block;
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--color-jugador);
  box-shadow: 0 0 0 1px rgb(0 0 0 / 40%);
}

/* ---------- Mi nave: el panel destacado ---------- */
.mi-nave {
  border-color: var(--c-cian);
  border-top-width: 3px;
}

.nombre-nave {
  font-size: var(--texto-xl);
}

.tripulacion {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
  margin-bottom: var(--sp-4);
}

.tripulante {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  min-height: 44px;
  padding: var(--sp-2) var(--sp-3);
  background: var(--c-fondo-hundido);
  border: var(--borde);
  border-radius: var(--radio-1);
}

.tripulante-nombre {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  font-weight: 700;
}

.tripulante em,
.conectado em {
  font-weight: 400;
  color: var(--c-texto-3);
}

.tripulante.libre {
  justify-content: center;
  border-style: dashed;
  color: var(--c-texto-3);
  font-size: var(--texto-sm);
}

.acciones {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-3);
}

.btn-salir {
  margin-left: auto;
}

.ayuda {
  margin-top: var(--sp-3);
  font-size: var(--texto-sm);
  color: var(--c-texto-3);
}

.mi-nave .mensaje-error {
  margin-top: var(--sp-2);
}

/* ---------- Crear nave ---------- */
.fila-crear {
  display: flex;
  gap: var(--sp-2);
}

.fila-crear .btn {
  flex-shrink: 0;
  min-height: 44px;
}

/* ---------- Naves disponibles ---------- */
.naves {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
}

.nave {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  padding: var(--sp-3);
  background: var(--c-fondo-hundido);
  border: var(--borde);
  border-radius: var(--radio-1);
}

.nave.es-mia {
  border-color: var(--c-cian);
}

.nave-datos {
  min-width: 0;
}

.nave-datos strong {
  overflow-wrap: anywhere;
}

.detalle {
  font-size: var(--texto-sm);
  color: var(--c-texto-3);
}

.en-mision {
  color: var(--c-ambar);
}

.panel > .mensaje-error {
  margin-top: var(--sp-3);
}

.vacio {
  font-size: var(--texto-sm);
  color: var(--c-texto-3);
}

/* ---------- Conectados ---------- */
.lista-conectados {
  display: flex;
  flex-direction: column;
  gap: var(--sp-2);
}

.conectado {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  min-height: 32px;
}

@media (max-width: 860px) {
  .hangar-cuerpo {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 480px) {
  .hangar {
    padding: var(--sp-4) var(--sp-3);
  }

  .hangar-cabecera h1 {
    font-size: var(--texto-xl);
  }

  .fila-crear {
    flex-direction: column;
  }

  .acciones .btn {
    flex: 1 1 100%;
  }

  .btn-salir {
    margin-left: 0;
  }
}
</style>
