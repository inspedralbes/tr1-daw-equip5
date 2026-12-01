import { socket } from '@/services/socket'

// Cliente → servidor: avisa de cómo tengo el micro y la cámara
export function enviarMedia(audio, video) {
  socket.emit('media:state', { audio, video })
}