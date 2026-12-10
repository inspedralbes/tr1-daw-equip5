import { ref, watch } from 'vue'
import { socket } from '@/services/socket'
import { useGameStore } from '@/stores/game'

// Efectos de sonido de la nave. Los archivos están en public/assets/sonidos/
// y sus licencias en public/assets/CREDITOS.md.
// Uso: NaveView llama a iniciarSonido() al montarse y a detenerSonido() al
// desmontarse, igual que con movimiento.js y webrtc.js.

const VOLUMEN = 0.5
const CLAVE_SILENCIO = 'alerta-roja:silenciado'

// Nombre del sonido -> archivo
const ARCHIVOS = {
  entrar: 'entrar.mp3',
  alarma: 'alarma.mp3',
  reparacionOk: 'reparacion-ok.mp3',
  reparacionError: 'reparacion-error.mp3',
  encuentro: 'encuentro.mp3',
  victoria: 'victoria.mp3',
  derrota: 'derrota.mp3',
}

// --- Silenciar los efectos ---------------------------------------------------

function leerSilencio() {
  try {
    return localStorage.getItem(CLAVE_SILENCIO) === '1'
  } catch {
    return false
  }
}

// Es un ref para que el botón de silenciar se actualice solo al cambiarlo
export const silenciado = ref(leerSilencio())

export function alternarSilencio() {
  silenciado.value = !silenciado.value
  try {
    localStorage.setItem(CLAVE_SILENCIO, silenciado.value ? '1' : '0')
  } catch {
    // sin almacenamiento: el silencio solo dura esta sesión
  }
}

// --- Reproducir --------------------------------------------------------------

const audios = {}

function obtener(nombre) {
  if (!audios[nombre]) {
    const audio = new Audio(`/assets/sonidos/${ARCHIVOS[nombre]}`)
    audio.preload = 'auto'
    audios[nombre] = audio
  }
  return audios[nombre]
}

export function reproducir(nombre) {
  if (silenciado.value || !ARCHIVOS[nombre]) return

  // cloneNode: así un mismo sonido puede sonar dos veces a la vez
  const copia = obtener(nombre).cloneNode()
  copia.volume = VOLUMEN

  // El navegador rechaza el play() si no hay sonido o no se ha interactuado
  // con la página. No es un error del juego, así que se ignora.
  copia.play().catch(() => { })
}

// --- Enganche a los eventos del juego ------------------------------------------

function alAparecerAveria() {
  reproducir('alarma')
}

function alResolverseAveria() {
  // Lo emite el servidor a toda la sala: lo oye toda la tripulación
  reproducir('reparacionOk')
}

function alLlegarAlguien() {
  reproducir('encuentro')
}

function alTerminarPartida(datos) {
  reproducir(datos?.status === 'won' ? 'victoria' : 'derrota')
}

let detenerVigilancia = null

export function iniciarSonido() {
  const game = useGameStore()

  // El vídeo de introducción tiene su propio audio. Si aún se está mostrando,
  // el sonido de entrada espera a que termine para no pisarlo.
  if (game.introPendiente) {
    detenerVigilancia = watch(
      () => game.introPendiente,
      (pendiente) => {
        if (!pendiente) reproducir('entrar')
      },
    )
  } else {
    reproducir('entrar')
  }

  socket.on('server:breakdown', alAparecerAveria)
  socket.on('server:breakdownResolved', alResolverseAveria)
  socket.on('zone:member-joined', alLlegarAlguien)
  socket.on('server:gameOver', alTerminarPartida)
}

export function detenerSonido() {
  detenerVigilancia?.()
  detenerVigilancia = null

  socket.off('server:breakdown', alAparecerAveria)
  socket.off('server:breakdownResolved', alResolverseAveria)
  socket.off('zone:member-joined', alLlegarAlguien)
  socket.off('server:gameOver', alTerminarPartida)
}