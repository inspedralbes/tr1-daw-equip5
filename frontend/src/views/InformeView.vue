<script setup>
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/user'

const user = useUserStore()
const router = useRouter()

function embarcar () {
  if (!user.name) return
  router.push('/hangar')
}
</script>

<template>
  <main class="informe">
    <section class="panel">
      <h1>Alerta Roja</h1>
      <div class="campo">
        <label for="informe-nombre">Tu nombre</label>
        <input id="informe-nombre" v-model="user.name" class="entrada-texto" placeholder="Tu nombre" />
      </div>
      <button type="button" class="btn btn-primario btn-grande" @click="embarcar">Embarcar</button>
    </section>
  </main>
</template>

<style scoped>
.informe {
  display: grid;
  place-items: center;
  min-height: 100dvh;
  padding: var(--sp-4);
}

.panel {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  width: min(420px, 100%);
}
</style>
