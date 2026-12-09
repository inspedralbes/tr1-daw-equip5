<script setup>
import { silenciado, alternarSilencio } from '@/services/sonido'
</script>

<template>
  <button type="button" class="btn boton-sonido" @click="alternarSilencio">
    {{ silenciado ? 'Efectos silenciados' : 'Efectos activados' }}
  </button>
</template>

<style scoped>
.boton-sonido {
  align-self: center;
}
</style>