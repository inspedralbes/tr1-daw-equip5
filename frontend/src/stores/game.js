import { defineStore } from 'pinia'

// Estado de la misión en curso. Se rellena con el payload de 'game:started'
// justo antes de navegar a /nave/:roomId.
export const useGameStore = defineStore('game', {
  state: () => ({
    roomId: null,
    endsAt: null,      // momento de fin de la misión, en hora del SERVIDOR (ms)
    clockOffset: 0,    // hora del servidor - hora de este navegador (ms)
    ship: { oxygen: 0 },
    introPendiente: false // true justo al despegar: hay que mostrar el vídeo de introducción
  }),

  getters: {
    enMision: (state) => state.endsAt !== null
  },

  actions: {
    start({ roomId, endsAt, serverTime, ship }) {
      this.roomId = roomId
      this.endsAt = endsAt
      // Los relojes de los PCs no coinciden: guardamos la diferencia con el servidor
      this.clockOffset = serverTime - Date.now()
      this.ship = { ...ship }
      this.introPendiente = true
    },

    cerrarIntro() {
      this.introPendiente = false
    },

    // Milisegundos que quedan de misión (nunca negativo). No es reactivo:
    msRestantes() {
      if (this.endsAt === null) return 0
      return Math.max(0, this.endsAt - (Date.now() + this.clockOffset))
    },

    reset() {
      this.$reset()
    }
  }
})