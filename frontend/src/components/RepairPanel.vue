<script setup>
import { onMounted, onBeforeUnmount } from 'vue'
import { bus } from '@/game/bus'

const props = defineProps({
  // Lo que manda el servidor en server:panelData:
  // { consoleId, zoneId, failureId, nombre, tipo, createdAt, wires: [{ id, color }] }
  panel: { type: Object, required: true },
})
const emit = defineEmits(['close', 'attempt'])

function cerrar() {
  emit('close')
}
function cortar(wireId) {
  emit('attempt', { failureId: props.panel.failureId, answer: wireId })
}
function alPulsarTecla(e) {
  if (e.key === 'Escape') cerrar()
}

// Mientras el panel está abierto, el avatar no se mueve (Phaser escucha player:freeze)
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
    <section class="modal" role="dialog" aria-modal="true">
      <h2>⚡ Consola · {{ panel.nombre }}</h2>
      <p class="averia">Avería: {{ panel.tipo }}</p>

      <div v-for="w in panel.wires" :key="w.id" class="cable">
        <span class="hilo" :style="{ background: w.color }"></span>
        <button @click="cortar(w.id)">Cortar</button>
      </div>

      <p>Describe lo que ves a quien está en el puente.</p>
      <p class="aviso">Un fallo resta oxígeno.</p>
      <button class="cerrar" @click="cerrar">Cerrar (Esc)</button>
    </section>
  </div>
</template>

<style scoped>
.fondo {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  display: grid;
  place-items: center;
  z-index: 100;
}
.modal {
  background: #1e293b;
  color: white;
  padding: 24px;
  border-radius: 12px;
  width: min(520px, 90vw);
  font-family: sans-serif;
}
.averia {
  color: #94a3b8;
}
.cable {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 12px 0;
}
.hilo {
  flex: 1;
  height: 9px;
  border-radius: 4px;
}
.aviso {
  color: #f87171;
}
.cerrar {
  margin-top: 12px;
}
</style>