<script setup>
import { computed } from 'vue'

const props = defineProps({
  status: { type: String, required: true },
  shipState: { type: Object, default: () => ({}) },
  elapsedSeconds: { type: Number, default: 0 }
})

const emit = defineEmits(['repeat', 'leave'])

const isWin = computed(() => props.status === 'won')

const tiempoSobrevivido = computed(() => {
  const time = Math.max(0, Math.floor(props.elapsedSeconds))
  const min = Math.floor(time / 60)
  const sec = String(time % 60).padStart(2, '0')

  return `${String(min).padStart(2, '0')}:${sec}`
})  
</script>

<template>
  <div class="game-over-overlay" :class="isWin ? 'bg-win' : 'bg-lose'">
    <div class="modal-panel">
      <div class="icon-container" :class="isWin ? 'text-win' : 'text-lose'">
        <svg v-if="isWin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
        <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
          <line x1="12" y1="9" x2="12" y2="13"/>
          <line x1="12" y1="17" x2="12.01" y2="17"/>
        </svg>
      </div>

      <h1>{{ isWin ? 'SUPERVIVENCIA COMPLETADA' : 'INTEGRIDAD CRÍTICA 0%' }}</h1>
      <p class="subtitle">{{ isWin ? 'Habéis aguantado el infierno. La nave está a salvo.' : 'La nave ha colapsado por exceso de averías.' }}</p>

      <div class="stats-grid">
        <div class="stat-box">
          <span>Tiempo en pie</span>
          <strong>{{ tiempoSobrevivido }}</strong>
        </div>
        <div class="stat-box">
          <span>Averías activas al final</span>
          <strong>{{ shipState?.averiasActivas || 0 }}</strong>
        </div>
        <div class="stat-box">
          <span>Integridad final</span>
          <strong :class="isWin ? 'text-win' : 'text-lose'">{{ isWin ? shipState?.integrity + '%' : 'Destruida' }}</strong>
        </div>
      </div>

      <div class="actions">
        <button class="btn-repeat" @click="emit('repeat')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
          Volver a la Sala de Espera
        </button>
        <button class="btn-leave" @click="emit('leave')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          Abandonar Nave
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.game-over-overlay { position: fixed; inset: 0; z-index: 9999; display: grid; place-items: center; padding: 20px; font-family: sans-serif; backdrop-filter: blur(10px); }
.bg-win { background: rgba(2, 44, 34, 0.85); }
.bg-lose { background: rgba(69, 10, 10, 0.85); }

.modal-panel { background: #0f172a; border: 2px solid #334155; border-radius: 16px; padding: 40px; text-align: center; max-width: 600px; width: 100%; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5); }
.bg-win .modal-panel { border-color: #10b981; box-shadow: 0 0 40px rgba(16, 185, 129, 0.2); }
.bg-lose .modal-panel { border-color: #ef4444; box-shadow: 0 0 40px rgba(239, 68, 68, 0.2); }

.icon-container { display: flex; justify-content: center; margin-bottom: 20px; }
.icon-container svg { width: 64px; height: 64px; }
.text-win { color: #10b981; }
.text-lose { color: #ef4444; }

h1 { margin: 0; font-size: 2.2rem; color: #f8fafc; letter-spacing: 1px; }
.subtitle { color: #94a3b8; font-size: 1.1rem; margin: 10px 0 30px; }

.stats-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin-bottom: 40px; }
.stat-box { background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 15px; display: flex; flex-direction: column; gap: 8px; }
.stat-box span { font-size: 0.8rem; text-transform: uppercase; color: #94a3b8; font-weight: bold; }
.stat-box strong { font-size: 1.5rem; color: #e2e8f0; }

.actions { display: flex; gap: 15px; justify-content: center; }
button { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 12px 24px; border-radius: 8px; font-weight: bold; font-size: 1rem; cursor: pointer; transition: 0.2s; }
button svg { width: 20px; height: 20px; }

.btn-repeat { background: #38bdf8; color: #082f49; border: none; }
.btn-repeat:hover { background: #0ea5e9; transform: translateY(-2px); }
.btn-leave { background: transparent; border: 2px solid #64748b; color: #cbd5e1; }
.btn-leave:hover { border-color: #f1f5f9; color: #f8fafc; }
</style>