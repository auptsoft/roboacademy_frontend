<script setup lang="ts">
import { Loader2 } from 'lucide-vue-next'

withDefaults(defineProps<{ label?: string }>(), { label: 'Loading…' })
</script>

<template>
  <div class="sim-loading" role="status" aria-live="polite">
    <Loader2 :size="18" class="sim-loading__spinner" aria-hidden="true" />
    <span>{{ label }}</span>
  </div>
</template>

<style scoped>
.sim-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 120px;
  padding: 24px;
  color: var(--fg-3);
  font-size: 14px;
}

.sim-loading__spinner {
  animation: sim-loading-spin 0.9s linear infinite;
}

@keyframes sim-loading-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .sim-loading__spinner {
    animation-duration: 2.4s;
  }
}
</style>
