import { createRouter, createWebHistory } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { useGameStore } from '@/stores/game'
import EntradaView from '@/views/EntradaView.vue'
import HangarView from '@/views/HangarView.vue'
import NaveView from '@/views/NaveView.vue'
import InformeView from '@/views/InformeView.vue'
import SummaryView from '@/views/SummaryView.vue'
const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'entrada', component: EntradaView },
    { path: '/hangar', name: 'hangar', component: HangarView, meta: { necesitaNombre: true } },
    { path: '/nave/:roomId', name: 'nave', component: () => import('@/views/NaveView.vue'), meta: { necesitaNombre: true, necesitaMision: true } },
    { path: '/informe', name: 'informe', component: InformeView, meta: { necesitaNombre: true } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
    { path: '/summary', component: SummaryView }
  ],
})

router.beforeEach((to) => {
  const user = useUserStore()

  if (to.meta.necesitaNombre && !user.name) {
    return { name: 'entrada' }
  }

  // La nave solo se abre si el servidor ha anunciado el despegue de ESA nave
  // (HangarView guarda el roomId en el store 'game' al recibir 'game:started').
  if (to.meta.necesitaMision) {
    const game = useGameStore()
    if (game.roomId !== to.params.roomId) {
      return { name: 'hangar' }
    }
  }
})

export default router