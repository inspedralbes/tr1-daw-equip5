<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import Phaser from 'phaser'
import NaveScene from '@/game/NaveScene'
import { bus } from '@/game/bus'
import { useUserStore } from '@/stores/user'
import { socket } from '@/services/socket'
import { usePlayersStore } from '@/stores/players'
import { useCallStore } from '@/stores/call'
import { enviarMedia } from '@/services/media'

const emit = defineEmits(['ready', 'mapaCargado'])

const user = useUserStore()
const players = usePlayersStore()
const callStore = useCallStore()
const contenedor = ref(null)

// IMPORTANTE: variables normales, NO ref() ni reactive().
// Vue envolvería los objetos de Phaser en proxies y daría fallos y lentitud.
let game = null
let observer = null

// #106: salas con avería en el último estado, y si Phaser ya está listo para escuchar
let salasConAveria = new Set()
let escenaLista = false

function alCambiarEstadoNave(datos) {
  if (!escenaLista) return // aún no hay escena: llegará otro estado en 1 s
  const ahora = new Set((datos?.averias ?? []).map((a) => a.zoneId))

  for (const sala of ahora) {
    if (!salasConAveria.has(sala)) bus.emit('failure:alarm', { roomZone: sala })
  }

  for (const sala of salasConAveria) {
    if (!ahora.has(sala)) bus.emit('failure:cleared', { roomZone: sala })
  }
  salasConAveria = ahora
}

function alRecibirElementos(elementos) {
  emit('mapaCargado', elementos)
}

// Cuando la escena está lista: avisamos a NaveView y le decimos a Phaser quién soy
// (Phaser no puede leer Pinia, así que se lo pasamos por el bus)
// Cuando la escena está lista: avisamos a NaveView, le decimos a Phaser quién soy
// y le decimos al servidor que ya estamos dentro de la nave
function alEscenaLista(posicion) {
  emit('ready')
  bus.emit('player:init', { id: user.id, name: user.name, color: user.color })

  socket.timeout(5000).emit('room:enter', posicion, (err, res) => {
    if (err || !res?.ok) {
      console.warn('No se ha podido entrar en la nave', err || res?.error)
      return
    }
    players.setAll(res.data.players, user.id)
    callStore.setConfig({ iceServers: res.data.iceServers })
    // Los que ya estaban en la nave: Phaser crea sus astronautas
    bus.emit('game:init', { myId: user.id, users: res.data.players })

    // #106: ya estamos dentro y Phaser escucha: pintamos las averías que ya había
    escenaLista = true
    alCambiarEstadoNave(res.data.shipState)
    enviarMedia(user.media.audio, user.media.video)
  })
}

// Servidor → Phaser: alguien ha llegado a la nave
function alEntrarJugador({ player }) {
  players.add(player)
  bus.emit('remote:joined', player)
}

// Servidor → store: alguien ha cambiado su micro o su cámara
function alCambiarMedia({ id, audio, video }) {
  players.update({ id, media: { audio, video } })
}

// Servidor → Phaser: alguien se ha ido de la nave
function alSalirJugador({ id }) {
  players.remove(id)
  bus.emit('remote:left', { id })
}

// Servidor → Phaser: quién está en el intercom (#91)
function alCambiarIntercom(datos) {
  bus.emit('intercom:state', datos)
}

// Servidor → Phaser: posiciones en lote (batch) del tick del servidor
function alRecibirPosiciones(datos) {
  const lista = Array.isArray(datos) ? datos : datos?.positions
  if (Array.isArray(lista)) bus.emit('remote:positions', lista)
}

// Servidor → Phaser: corrección de posición cuando un movimiento no es válido
function alCorregirPosicion(pos) {
  bus.emit('player:correct', pos)
}

// Phaser → servidor: el jugador ha pulsado E junto a una consola.
// El servidor responderá con server:panelData solo si está en la sala y hay avería.
function alInteractuarConsola({ consoleId }) {
  socket.emit('client:consoleOpen', { consoleId })
}

onMounted(() => {
  if (game) return // nunca dos juegos a la vez

  // Antes de crear el juego, para no perder los avisos de la escena
  bus.on('scene:ready', alEscenaLista)
  bus.on('mapa:elementos', alRecibirElementos)
  bus.on('console:interact', alInteractuarConsola)

  socket.on('room:player-joined', alEntrarJugador)
  socket.on('room:player-left', alSalirJugador)
  socket.on('players:positions', alRecibirPosiciones)
  socket.on('player:correct', alCorregirPosicion)
  socket.on('media:state-changed', alCambiarMedia)
  socket.on('intercom:state', alCambiarIntercom)
  socket.on('server:shipState', alCambiarEstadoNave)


  game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: contenedor.value,
    // El mapa mide 40x25 tiles de 32 px = 1280x800. El mundo siempre es de este
    // tamaño y FIT lo escala al contenedor manteniendo la proporción.
    width: 1280,
    height: 800,
    backgroundColor: '#0b1420', // = --c-fondo-hundido
    pixelArt: true,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    physics: { default: 'arcade', arcade: { debug: false } },
    scene: [NaveScene],
  })

  // El contenedor puede cambiar de tamaño sin que cambie la ventana
  // (p. ej. al abrir el panel de vídeo o el de tripulación) y Phaser no se entera solo.
  observer = new ResizeObserver(() => {
    if (game?.isBooted) game.scale.refresh()
  })
  observer.observe(contenedor.value)
})

onUnmounted(() => {
  observer?.disconnect()
  observer = null

  game?.destroy(true) // true = quita también el <canvas> del DOM
  game = null

  bus.all.clear() // norma 3 del documento del bus: si no, los mensajes llegan repetidos

  socket.off('room:player-joined', alEntrarJugador)
  socket.off('room:player-left', alSalirJugador)
  socket.off('players:positions', alRecibirPosiciones)
  socket.off('player:correct', alCorregirPosicion)
  socket.off('media:state-changed', alCambiarMedia)
  socket.off('intercom:state', alCambiarIntercom)
  socket.off('server:shipState', alCambiarEstadoNave)
  
  salasConAveria = new Set()
  escenaLista = false
  players.reset()
})
</script>

<template>
  <div ref="contenedor" class="lienzo-phaser" role="region" aria-label="Mapa de la nave. Muévete con las flechas o W, A, S, D"></div>
</template>

<style scoped>
/* El hueco del mapa (.nave-mapa) es un contenedor: el lienzo mide lo máximo que
   cabe con proporción 8:5 (1280×800), sin bandas ni recortes. FIT de Phaser
   escala el mundo a este tamaño. El marco es un outline para no restar espacio. */
.lienzo-phaser {
  width: min(100cqw, 160cqh);
  aspect-ratio: 8 / 5;
  background: var(--c-fondo-hundido);
  outline: 1px solid var(--c-borde);
  border-radius: var(--radio-2);
  overflow: hidden;
}
/* En móvil el hueco solo mide ancho: cqh cae a la altura de la ventana,
   así que el mapa usa todo el ancho sin pasar de 1,6 × el alto visible. */

.lienzo-phaser :deep(canvas) {
  display: block;
  image-rendering: pixelated;
}
</style>
